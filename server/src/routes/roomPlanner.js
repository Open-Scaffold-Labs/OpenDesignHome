import express from 'express';
import {
  body, intId, floorPlanCreateBody, floorPlanUpdateBody, floorPlanImportBody, floorPlanPreviewBody, processImagesBody, emptyBody,
} from '../validation.js';
import { z } from 'zod';

const router = express.Router();
// cadToSpacePlan stub — CAD bridge not yet ported
const convertCanvasDataToSpacePlan = (data) => data;

// Floor plans and projects are owned by the authenticated user within their tenant: every query
// filters on org_id AND owner_user_id taken from the session (req.tenant), never from the request.

const toJson = (v) => (v === undefined ? undefined : typeof v === 'string' ? v : JSON.stringify(v));

// Returns the project row when it exists in the caller's tenant and is owned by the caller.
async function ownedProject(c, { orgId, userId }, projectId) {
  const r = await c.query(
    'SELECT id FROM oia_projects WHERE id = $1 AND org_id = $2 AND owner_user_id = $3',
    [projectId, orgId, userId]
  );
  return r.rows[0] || null;
}

// ── Projects ──
const projectBody = z.object({
  name: z.string().trim().min(1).max(255),
  description: z.string().max(20000).optional().nullable(),
}).strict();

router.get('/projects', async (req, res) => {
  try {
    const result = await req.tdb.query(
      'SELECT * FROM oia_projects WHERE org_id = $1 AND owner_user_id = $2 ORDER BY "updatedAt" DESC',
      [req.tenant.orgId, req.tenant.userId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching projects:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/projects', body(projectBody), async (req, res) => {
  try {
    const result = await req.tdb.query(
      `INSERT INTO oia_projects (org_id, owner_user_id, name, description) VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.tenant.orgId, req.tenant.userId, req.body.name, req.body.description ?? null]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating project:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET all floor plans (optionally filter by projectId)
router.get('/', async (req, res) => {
  try {
    const { projectId } = req.query;
    const limit = Math.min(Math.max(parseInt(req.query.limit ?? 50, 10) || 50, 1), 200);
    const offset = Math.max(parseInt(req.query.offset ?? 0, 10) || 0, 0);

    const params = [req.tenant.orgId, req.tenant.userId];
    let query = 'SELECT * FROM oia_floor_plans WHERE org_id = $1 AND owner_user_id = $2';

    if (projectId) {
      params.push(intId(projectId) ?? 0);
      query += ` AND "projectId" = $${params.length}`;
    }

    params.push(limit, offset);
    query += ` ORDER BY "updatedAt" DESC LIMIT $${params.length - 1} OFFSET $${params.length}`;

    const result = await req.tdb.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching floor plans:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET list of imported floor plans available for conversion to space plans
router.get('/importable-floor-plans', async (req, res) => {
  try {
    const { projectId } = req.query;
    const params = [req.tenant.orgId, req.tenant.userId];
    let query = `
      SELECT fp.id, fp.name, fp.room, fp."projectId", fp.width, fp.height,
             fp."createdAt", p.name as "projectName"
      FROM oia_floor_plans fp
      LEFT JOIN oia_projects p ON fp.org_id = p.org_id AND fp."projectId" = p.id
      WHERE fp.org_id = $1 AND fp.owner_user_id = $2 AND fp."canvasData" IS NOT NULL
    `;

    if (projectId) {
      params.push(intId(projectId) ?? 0);
      query += ` AND fp."projectId" = $${params.length}`;
    }

    query += ` ORDER BY fp."createdAt" DESC LIMIT 50`;
    const result = await req.tdb.query(query, params);

    res.json(result.rows.map(row => ({
      ...row,
      hasCanvasData: true,
    })));
  } catch (error) {
    console.error('Error fetching importable floor plans:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET single floor plan
router.get('/:id', async (req, res, next) => {
  const id = intId(req.params.id);
  if (!id) return next('route');
  try {
    const result = await req.tdb.query(
      'SELECT * FROM oia_floor_plans WHERE id = $1 AND org_id = $2 AND owner_user_id = $3',
      [id, req.tenant.orgId, req.tenant.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Floor plan not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching floor plan:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// CREATE floor plan
router.post('/', body(floorPlanCreateBody), async (req, res) => {
  try {
    const { projectId, name, room, canvasData, width, height } = req.body;
    const out = await req.tdb.tx(async (c) => {
      if (projectId && !(await ownedProject(c, req.tenant, projectId))) return null;
      const result = await c.query(
        `INSERT INTO oia_floor_plans (org_id, "projectId", name, room, "canvasData", width, height, owner_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [req.tenant.orgId, projectId || null, name, room || null, toJson(canvasData) || '{}', width || 800, height || 600, req.tenant.userId]
      );
      return result.rows[0];
    });
    if (!out) return res.status(404).json({ error: 'Project not found' });
    res.status(201).json(out);
  } catch (error) {
    console.error('Error creating floor plan:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// UPDATE floor plan
router.put('/:id', body(floorPlanUpdateBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Floor plan not found' });
  try {
    const { name, room, canvasData, width, height } = req.body;

    const result = await req.tdb.query(
      `UPDATE oia_floor_plans
       SET name = COALESCE($1, name),
           room = COALESCE($2, room),
           "canvasData" = COALESCE($3::jsonb, "canvasData"),
           width = COALESCE($4, width),
           height = COALESCE($5, height),
           "updatedAt" = CURRENT_TIMESTAMP
       WHERE id = $6 AND org_id = $7 AND owner_user_id = $8
       RETURNING *`,
      [name ?? null, room ?? null, toJson(canvasData) ?? null, width ?? null, height ?? null, id, req.tenant.orgId, req.tenant.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Floor plan not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating floor plan:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE floor plan
router.delete('/:id', body(emptyBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Floor plan not found' });
  try {
    const result = await req.tdb.query(
      'DELETE FROM oia_floor_plans WHERE id = $1 AND org_id = $2 AND owner_user_id = $3 RETURNING id',
      [id, req.tenant.orgId, req.tenant.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Floor plan not found' });
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting floor plan:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ══════════════════════════════════════════
// CAD → SPACE PLAN BRIDGE
// ══════════════════════════════════════════

// POST convert a floor plan to a space plan
router.post('/import-from-floor-plan', body(floorPlanImportBody), async (req, res) => {
  try {
    const { floorPlanId, name, roomHeight = 96 } = req.body;

    // Fetch the floor plan's canvasData (owned by the caller, within the tenant)
    const fpResult = await req.tdb.query(
      'SELECT * FROM oia_floor_plans WHERE id = $1 AND org_id = $2 AND owner_user_id = $3',
      [floorPlanId, req.tenant.orgId, req.tenant.userId]
    );

    if (fpResult.rows.length === 0) {
      return res.status(404).json({ error: 'Floor plan not found' });
    }

    const floorPlan = fpResult.rows[0];
    const canvasData = typeof floorPlan.canvasData === 'string'
      ? JSON.parse(floorPlan.canvasData) : floorPlan.canvasData;

    if (!canvasData || !canvasData.walls || canvasData.walls.length === 0) {
      return res.status(400).json({ error: 'Floor plan has no wall data to convert' });
    }

    // Convert canvasData → SpacePlan format
    const planName = name || floorPlan.name || 'Imported Plan';
    const spacePlan = convertCanvasDataToSpacePlan(canvasData, {
      name: planName,
      roomHeight,
    });

    // Save as a new floor plan entry (space plans are stored in the same table)
    const result = await req.tdb.query(
      `INSERT INTO oia_floor_plans
       (org_id, name, "projectId", room, "canvasData", width, height, owner_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        req.tenant.orgId,
        planName,
        floorPlan.projectId,
        floorPlan.room,
        JSON.stringify(spacePlan),
        floorPlan.width,
        floorPlan.height,
        req.tenant.userId,
      ]
    );

    res.status(201).json({
      ...result.rows[0],
      conversionSummary: spacePlan._importMetadata,
    });
  } catch (error) {
    console.error('Error converting floor plan to space plan:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST preview conversion without saving
router.post('/preview-conversion', body(floorPlanPreviewBody), async (req, res) => {
  try {
    const { floorPlanId } = req.body;

    const fpResult = await req.tdb.query(
      'SELECT * FROM oia_floor_plans WHERE id = $1 AND org_id = $2 AND owner_user_id = $3',
      [floorPlanId, req.tenant.orgId, req.tenant.userId]
    );

    if (fpResult.rows.length === 0) {
      return res.status(404).json({ error: 'Floor plan not found' });
    }

    const floorPlan = fpResult.rows[0];
    const canvasData = typeof floorPlan.canvasData === 'string'
      ? JSON.parse(floorPlan.canvasData) : floorPlan.canvasData;

    if (!canvasData) {
      return res.json({ canConvert: false, reason: 'No canvas data' });
    }

    const spacePlan = convertCanvasDataToSpacePlan(canvasData, {
      name: floorPlan.name || 'Preview',
    });

    res.json({
      canConvert: true,
      floorPlanName: floorPlan.name,
      summary: {
        walls: Object.keys(spacePlan.surfaces).length,
        doors: Object.values(spacePlan.openings).filter(o => o.openingType === 'door').length,
        windows: Object.values(spacePlan.openings).filter(o => o.openingType === 'window').length,
        furniture: Object.keys(spacePlan.items).length,
        annotations: Object.keys(spacePlan.annotations).length,
        roomWidth: Math.round(spacePlan.roomWidth),
        roomDepth: Math.round(spacePlan.roomDepth),
      },
    });
  } catch (error) {
    console.error('Error previewing conversion:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── POST /process-images — Optimize room rendering images (thumbnails + metadata) ───
router.post('/process-images', body(processImagesBody), async (req, res) => {
  try {
    const { imageUrl, maxWidth = 500 } = req.body;

    const { ImageProcessor } = await import('@openscaffold/integrations/imaging');

    // Fetch the image
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) return res.status(400).json({ error: 'Failed to fetch image' });
    const buffer = Buffer.from(await imgRes.arrayBuffer());

    // Process image: metadata, thumbnail, for room renderings
    const [metadata, thumbnail] = await Promise.all([
      ImageProcessor.metadata(buffer),
      ImageProcessor.thumbnail(buffer, { width: maxWidth, height: Math.round(maxWidth * 0.75) }).catch(() => null),
    ]);

    res.json({
      success: true,
      original: {
        width: metadata.width,
        height: metadata.height,
        format: metadata.format,
        aspectRatio: metadata.width / metadata.height,
      },
      thumbnail: thumbnail ? { data: thumbnail.toString('base64'), width: maxWidth } : null,
    });
  } catch (error) {
    console.error('Error processing images:', error);
    res.status(501).json({ error: 'Image processing not available', details: error.message });
  }
});

export default router;
