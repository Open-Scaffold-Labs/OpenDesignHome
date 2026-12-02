import express from 'express';
import { intId } from '../validation.js';
import { dollarsSql } from '../money.js';
const router = express.Router();

// All reads are scoped to the caller's tenant and to projects / tear sheets they own.

/**
 * GET /api/renderer3d/project/:projectId/products
 *
 * Fetches tear sheet products associated with a project.
 * Returns real product data (dimensions, materials, finishes, pricing) for the 3D renderer.
 */
router.get('/project/:projectId/products', async (req, res) => {
  try {
    const projectId = intId(req.params.projectId);
    if (!projectId) return res.json({ data: [] });

    const result = await req.tdb.query(`
      SELECT
        pts.id,
        pts."projectId",
        pts."tearSheetId",
        pts."furnitureItemId",
        pts.room,
        pts.quantity,
        pts.notes,
        ts."productName",
        ts."productSku",
        ts.category,
        ts.subcategory,
        ts.description,
        ts.dimensions,
        ts.materials,
        ts.finishes,
        ${dollarsSql('ts.trade_price_cents')} AS "tradePrice",
        ${dollarsSql('ts.retail_price_cents')} AS "retailPrice",
        ts."leadTimeWeeks",
        ts."imageUrls",
        ts."tearSheetData",
        ts.collection
      FROM oia_project_tear_sheets pts
      JOIN oia_tear_sheets ts ON ts.org_id = pts.org_id AND pts."tearSheetId" = ts.id
      JOIN oia_projects pr ON pr.org_id = pts.org_id AND pr.id = pts."projectId"
      WHERE pts.org_id = $2 AND pr.owner_user_id = $3 AND pts."projectId" = $1
      ORDER BY pts.room, ts."productName"
    `, [projectId, req.tenant.orgId, req.tenant.userId]);

    res.json({ data: result.rows });
  } catch (error) {
    console.error('Error fetching project products:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/renderer3d/project/:projectId/products-by-room
 *
 * Fetches tear sheet products organized by room.
 * Useful for presentation mode to highlight products in context.
 */
router.get('/project/:projectId/products-by-room', async (req, res) => {
  try {
    const projectId = intId(req.params.projectId);
    if (!projectId) return res.json({ data: [] });

    const result = await req.tdb.query(`
      SELECT
        pts.room,
        COUNT(DISTINCT pts.id) as "productCount",
        COALESCE(SUM(pts.quantity), 0) as "totalQuantity",
        json_agg(
          json_build_object(
            'id', pts.id,
            'tearSheetId', pts."tearSheetId",
            'furnitureItemId', pts."furnitureItemId",
            'productName', ts."productName",
            'productSku', ts."productSku",
            'category', ts.category,
            'subcategory', ts.subcategory,
            'dimensions', ts.dimensions,
            'materials', ts.materials,
            'finishes', ts.finishes,
            'tradePrice', ${dollarsSql('ts.trade_price_cents')},
            'retailPrice', ${dollarsSql('ts.retail_price_cents')},
            'imageUrls', ts."imageUrls",
            'quantity', pts.quantity,
            'notes', pts.notes
          ) ORDER BY ts."productName"
        ) as products
      FROM oia_project_tear_sheets pts
      JOIN oia_tear_sheets ts ON ts.org_id = pts.org_id AND pts."tearSheetId" = ts.id
      JOIN oia_projects pr ON pr.org_id = pts.org_id AND pr.id = pts."projectId"
      WHERE pts.org_id = $2 AND pr.owner_user_id = $3 AND pts."projectId" = $1
      GROUP BY pts.room
      ORDER BY pts.room
    `, [projectId, req.tenant.orgId, req.tenant.userId]);

    res.json({ data: result.rows });
  } catch (error) {
    console.error('Error fetching products by room:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * GET /api/renderer3d/tearsheet/:tearSheetId
 *
 * Fetch detailed tear sheet product info for a specific product.
 */
router.get('/tearsheet/:tearSheetId', async (req, res) => {
  try {
    const tearSheetId = intId(req.params.tearSheetId);
    if (!tearSheetId) return res.status(404).json({ error: 'Tear sheet not found' });

    const result = await req.tdb.query(`
      SELECT * FROM oia_tear_sheets WHERE id = $1 AND org_id = $2 AND owner_user_id = $3
    `, [tearSheetId, req.tenant.orgId, req.tenant.userId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Tear sheet not found' });
    }

    res.json({ data: result.rows[0] });
  } catch (error) {
    console.error('Error fetching tear sheet:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
