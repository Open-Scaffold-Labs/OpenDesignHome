import express from 'express';
import { dollarsSql } from '../money.js';
import {
  body, intId, vendorBody, vendorPatchBody, productBody, productPatchBody, productCodesBody, productManualBody,
  productImportUrlBody, selectionBody, selectionPatchBody, sampleBody, samplePatchBody, favoriteToggleBody,
  thumbnailBody, analyzeBody, approvalEmailBody, emptyBody,
} from '../validation.js';

const router = express.Router();

// Tenant scoping: every statement filters on org_id from the authenticated session (req.tenant) and
// runs in a tenant-scoped transaction (req.tdb). Money is stored as integer cents; dollar fields
// (price, retailPrice, basePrice, selectedPrice) are produced at the API edge.

const PRODUCT_DOLLARS = `${dollarsSql('p.price_cents')} AS price, ${dollarsSql('p.retail_price_cents')} AS "retailPrice", ${dollarsSql('p.price_cents')} AS "basePrice"`;
const PRODUCT_RETURNING = `*, ${dollarsSql('price_cents')} AS price, ${dollarsSql('retail_price_cents')} AS "retailPrice", ${dollarsSql('price_cents')} AS "basePrice"`;

// Best-effort activity trail (never fails the request).
async function logActivity(req, { projectId = null, action, entityType, entityId, details = {} }) {
  try {
    await req.tdb.query(
      `INSERT INTO oia_activity_log (org_id, "projectId", "userId", action, "entityType", "entityId", details)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [req.tenant.orgId, projectId, req.tenant.userId, action, entityType, entityId == null ? null : String(entityId), JSON.stringify(details)]
    );
  } catch (logErr) { /* silent */ }
}

const fkViolation = (err) => err.code === '23503';

// ===== VENDORS =====

// GET all vendors with search
router.get('/vendors', async (req, res) => {
  try {
    const { search, type, status } = req.query;

    const params = [req.tenant.orgId];
    let query = `SELECT *, "contactEmail" AS email, "contactPhone" AS phone FROM oia_vendors WHERE org_id = $1`;

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (name ILIKE $${params.length} OR "vendorCode" ILIKE $${params.length})`;
    }

    if (type) {
      params.push(String(type));
      query += ` AND type = $${params.length}`;
    }

    if (status) {
      params.push(String(status));
      query += ` AND status = $${params.length}`;
    }

    query += ' ORDER BY name ASC';

    const result = await req.tdb.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching vendors:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST create vendor
router.post('/vendors', body(vendorBody), async (req, res) => {
  try {
    const { vendorCode, name, type, website, email, phone, status, notes } = req.body;

    const result = await req.tdb.query(
      `INSERT INTO oia_vendors (org_id, "vendorCode", name, type, website, "contactEmail", "contactPhone", status, notes)
       VALUES ($1, $2, $3, COALESCE($4, 'furniture'), $5, $6, $7, COALESCE($8, 'active'), $9) RETURNING *`,
      [req.tenant.orgId, vendorCode ?? null, name, type ?? null, website ?? null, email ?? null, phone ?? null, status ?? null, notes ?? null]
    );

    await logActivity(req, { action: 'created', entityType: 'vendor', entityId: result.rows[0].id, details: { name } });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating vendor:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT update vendor
router.put('/vendors/:id', body(vendorPatchBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Vendor not found' });
  try {
    const { vendorCode, name, type, website, email, phone, status, notes } = req.body;

    const result = await req.tdb.query(
      `UPDATE oia_vendors SET name = COALESCE($1, name), type = COALESCE($2, type),
       website = COALESCE($3, website), "contactEmail" = COALESCE($4, "contactEmail"), "contactPhone" = COALESCE($5, "contactPhone"),
       status = COALESCE($6, status), notes = COALESCE($7, notes), "vendorCode" = COALESCE($8, "vendorCode"),
       "updatedAt" = CURRENT_TIMESTAMP
       WHERE id = $9 AND org_id = $10 RETURNING *`,
      [name ?? null, type ?? null, website ?? null, email ?? null, phone ?? null, status ?? null, notes ?? null, vendorCode ?? null, id, req.tenant.orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Vendor not found' });
    }

    await logActivity(req, { action: 'updated', entityType: 'vendor', entityId: id, details: { summary: 'Vendor updated' } });

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating vendor:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== PRODUCTS =====

// GET all products with filters — root handler for /api/products
// (Also accessible via /api/products/products for backward compat)
const productListHandler = async (req, res) => {
  try {
    const { search, category, subcategory, vendorId, availability } = req.query;

    const params = [req.tenant.orgId];
    let query = `SELECT p.*, ${PRODUCT_DOLLARS}, v.name as "vendorName"
                 FROM oia_products p LEFT JOIN oia_vendors v ON v.org_id = p.org_id AND p."vendorId" = v.id
                 WHERE p.org_id = $1`;

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (p.name ILIKE $${params.length} OR p.description ILIKE $${params.length})`;
    }

    if (category) {
      params.push(String(category));
      query += ` AND p.category = $${params.length}`;
    }

    if (subcategory) {
      params.push(String(subcategory));
      query += ` AND p.subcategory = $${params.length}`;
    }

    if (vendorId) {
      params.push(intId(vendorId) ?? 0);
      query += ` AND p."vendorId" = $${params.length}`;
    }

    if (availability) {
      params.push(String(availability));
      query += ` AND p.status = $${params.length}`;
    }

    query += ' ORDER BY p.name ASC';

    const result = await req.tdb.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
router.get('/products', productListHandler);

// GET single product
const productDetailHandler = async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Product not found' });
  try {
    const result = await req.tdb.query(
      `SELECT p.*, ${PRODUCT_DOLLARS}, v.name as "vendorName"
       FROM oia_products p LEFT JOIN oia_vendors v ON v.org_id = p.org_id AND p."vendorId" = v.id
       WHERE p.id = $1 AND p.org_id = $2`,
      [id, req.tenant.orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching product:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
router.get('/products/:id', productDetailHandler);

// POST create product
const productCreateHandler = async (req, res) => {
  try {
    const { name, category, subcategory, description, imageUrl, basePrice, retailPrice, vendorId, leadTime, status } = req.body;

    const result = await req.tdb.query(
      `INSERT INTO oia_products (org_id, name, category, subcategory, description, "imageUrl", price_cents, retail_price_cents, "vendorId", "leadTime", status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, COALESCE($11, 'active')) RETURNING ${PRODUCT_RETURNING}`,
      [req.tenant.orgId, name, category ?? null, subcategory ?? null, description ?? null, imageUrl ?? null,
        basePrice ?? null, retailPrice ?? null, vendorId ?? null, leadTime ?? null, status ?? null]
    );

    await logActivity(req, { action: 'created', entityType: 'product', entityId: result.rows[0].id, details: { name } });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    // The composite (org_id, vendorId) foreign key rejects vendors outside the tenant.
    if (fkViolation(error)) return res.status(400).json({ error: 'Vendor not found' });
    console.error('Error creating product:', error);
    res.status(500).json({ error: 'Server error' });
  }
};
router.post('/products', body(productBody), productCreateHandler);

// POST products by specific product codes (SKUs) for showcase / targeted lookups
// POST body: { codes: ["P-WE-001", "P-KNOLL-002", ...] }
router.post('/by-codes', body(productCodesBody), async (req, res) => {
  try {
    const { codes } = req.body;
    const result = await req.tdb.query(
      `SELECT p.*, ${PRODUCT_DOLLARS}, v.name as "vendorName"
       FROM oia_products p
       LEFT JOIN oia_vendors v ON v.org_id = p.org_id AND p."vendorId" = v.id
       WHERE p.org_id = $2 AND p.sku = ANY($1)
       ORDER BY p.name ASC`,
      [codes, req.tenant.orgId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching products by codes:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== ROOT-LEVEL ALIASES =====
// Frontend calls /api/products (not /api/products/products)
// These MUST come after /vendors, /selections, /samples to avoid catching those as :id
router.get('/', productListHandler);
router.post('/', body(productBody), productCreateHandler);

// PUT update product
router.put('/products/:id', body(productPatchBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Product not found' });
  try {
    const { name, category, subcategory, description, imageUrl, basePrice, retailPrice, vendorId, leadTime, status } = req.body;

    const result = await req.tdb.query(
      `UPDATE oia_products SET name = COALESCE($1, name), category = COALESCE($2, category),
       subcategory = COALESCE($3, subcategory), description = COALESCE($4, description),
       "imageUrl" = COALESCE($5, "imageUrl"), price_cents = COALESCE($6, price_cents),
       retail_price_cents = COALESCE($7, retail_price_cents), "vendorId" = COALESCE($8, "vendorId"),
       "leadTime" = COALESCE($9, "leadTime"), status = COALESCE($10, status),
       "updatedAt" = CURRENT_TIMESTAMP
       WHERE id = $11 AND org_id = $12 RETURNING ${PRODUCT_RETURNING}`,
      [name ?? null, category ?? null, subcategory ?? null, description ?? null, imageUrl ?? null,
        basePrice ?? null, retailPrice ?? null, vendorId ?? null, leadTime ?? null, status ?? null, id, req.tenant.orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    await logActivity(req, { action: 'updated', entityType: 'product', entityId: id, details: { summary: 'Product updated' } });

    res.json(result.rows[0]);
  } catch (error) {
    if (fkViolation(error)) return res.status(400).json({ error: 'Vendor not found' });
    console.error('Error updating product:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== PROJECT SELECTIONS =====
// Selections belong to a project; access requires owning the project (same tenant).

const SELECTION_DOLLARS = `${dollarsSql('ps.selected_price_cents')} AS "selectedPrice"`;
const SELECTION_RETURNING = `*, ${dollarsSql('selected_price_cents')} AS "selectedPrice"`;

// GET all selections for a project
router.get('/selections', async (req, res) => {
  try {
    const { room, specStatus } = req.query;
    const projectId = intId(req.query.projectId);
    if (!req.query.projectId) return res.status(400).json({ error: 'projectId required' });
    if (!projectId) return res.json([]);

    const params = [projectId, req.tenant.orgId, req.tenant.userId];
    let query = `SELECT ps.*, ${SELECTION_DOLLARS}, p.name as "productName", p.category, ${dollarsSql('p.price_cents')} AS "basePrice"
                 FROM oia_project_selections ps
                 JOIN oia_projects pr ON pr.org_id = ps.org_id AND pr.id = ps."projectId"
                 LEFT JOIN oia_products p ON p.org_id = ps.org_id AND ps."productId" = p.id
                 WHERE ps."projectId" = $1 AND ps.org_id = $2 AND pr.owner_user_id = $3`;

    if (room) {
      params.push(String(room));
      query += ` AND ps.room = $${params.length}`;
    }

    if (specStatus) {
      params.push(String(specStatus));
      query += ` AND ps."specStatus" = $${params.length}`;
    }

    query += ' ORDER BY ps."selectedDate" DESC';

    const result = await req.tdb.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching selections:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST create selection
router.post('/selections', body(selectionBody), async (req, res) => {
  try {
    const { projectId, productId, room, quantity, selectedPrice, specStatus, notes } = req.body;
    const { orgId, userId } = req.tenant;

    const row = await req.tdb.tx(async (c) => {
      const owned = await c.query(
        'SELECT 1 FROM oia_projects WHERE id = $1 AND org_id = $2 AND owner_user_id = $3',
        [projectId, orgId, userId]
      );
      if (owned.rows.length === 0) return null;
      const result = await c.query(
        `INSERT INTO oia_project_selections (org_id, "projectId", "productId", room, quantity, selected_price_cents, "specStatus", notes, "selectedDate")
         VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7, 'specified'), $8, CURRENT_TIMESTAMP) RETURNING ${SELECTION_RETURNING}`,
        [orgId, projectId, productId ?? null, room ?? null, quantity || 1, selectedPrice ?? null, specStatus ?? null, notes ?? null]
      );
      return result.rows[0];
    });
    if (!row) return res.status(404).json({ error: 'Project not found' });

    await logActivity(req, { projectId, action: 'created', entityType: 'selection', entityId: row.id, details: { room, quantity } });

    res.status(201).json(row);
  } catch (error) {
    if (fkViolation(error)) return res.status(400).json({ error: 'Product not found' });
    console.error('Error creating selection:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT update selection
router.put('/selections/:id', body(selectionPatchBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Selection not found' });
  try {
    const { room, quantity, selectedPrice, specStatus, notes } = req.body;

    const result = await req.tdb.query(
      `UPDATE oia_project_selections ps SET room = COALESCE($1, ps.room), quantity = COALESCE($2, ps.quantity),
       selected_price_cents = COALESCE($3, ps.selected_price_cents), "specStatus" = COALESCE($4, ps."specStatus"),
       notes = COALESCE($5, ps.notes)
       FROM oia_projects pr
       WHERE ps.id = $6 AND ps.org_id = $7 AND pr.org_id = ps.org_id AND pr.id = ps."projectId" AND pr.owner_user_id = $8
       RETURNING ps.*, ${dollarsSql('ps.selected_price_cents')} AS "selectedPrice"`,
      [room ?? null, quantity ?? null, selectedPrice ?? null, specStatus ?? null, notes ?? null, id, req.tenant.orgId, req.tenant.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Selection not found' });
    }

    const updatedSelection = result.rows[0];
    await logActivity(req, { projectId: updatedSelection.projectId, action: 'updated', entityType: 'selection', entityId: id, details: { summary: 'Selection updated' } });

    res.json(updatedSelection);
  } catch (error) {
    console.error('Error updating selection:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE selection
router.delete('/selections/:id', body(emptyBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Selection not found' });
  try {
    const result = await req.tdb.query(
      `DELETE FROM oia_project_selections ps USING oia_projects pr
       WHERE ps.id = $1 AND ps.org_id = $2 AND pr.org_id = ps.org_id AND pr.id = ps."projectId" AND pr.owner_user_id = $3
       RETURNING ps.id, ps."projectId"`,
      [id, req.tenant.orgId, req.tenant.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Selection not found' });
    }

    await logActivity(req, { projectId: result.rows[0].projectId, action: 'deleted', entityType: 'selection', entityId: id, details: { summary: 'Selection deleted' } });

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting selection:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== MATERIAL SAMPLES =====
// Samples are tenant-level catalog entries (optionally linked to a product in the same tenant).

// GET all material samples
router.get('/samples', async (req, res) => {
  try {
    const params = [req.tenant.orgId];
    let query = `SELECT ms.* FROM oia_material_samples ms WHERE ms.org_id = $1`;

    if (req.query.productId) {
      params.push(intId(req.query.productId) ?? 0);
      query += ` AND ms."productId" = $${params.length}`;
    }

    query += ' ORDER BY ms."createdAt" DESC';

    const result = await req.tdb.query(query, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching samples:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST create material sample
router.post('/samples', body(sampleBody), async (req, res) => {
  try {
    const { name, material, finish, colorHex, productId, imageUrl } = req.body;

    const result = await req.tdb.query(
      `INSERT INTO oia_material_samples (org_id, "productId", name, material, finish, "colorHex", "imageUrl")
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [req.tenant.orgId, productId ?? null, name, material ?? null, finish ?? null, colorHex ?? null, imageUrl ?? null]
    );

    await logActivity(req, { action: 'created', entityType: 'sample', entityId: result.rows[0].id, details: { name } });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (fkViolation(error)) return res.status(400).json({ error: 'Product not found' });
    console.error('Error creating sample:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT update material sample
router.put('/samples/:id', body(samplePatchBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Sample not found' });
  try {
    const { name, material, finish } = req.body;

    const result = await req.tdb.query(
      `UPDATE oia_material_samples SET name = COALESCE($1, name), material = COALESCE($2, material), finish = COALESCE($3, finish)
       WHERE id = $4 AND org_id = $5 RETURNING *`,
      [name ?? null, material ?? null, finish ?? null, id, req.tenant.orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Sample not found' });
    }

    await logActivity(req, { action: 'updated', entityType: 'sample', entityId: id, details: { summary: 'Sample updated' } });

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating sample:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE material sample
router.delete('/samples/:id', body(emptyBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Sample not found' });
  try {
    const result = await req.tdb.query(
      'DELETE FROM oia_material_samples WHERE id = $1 AND org_id = $2 RETURNING id',
      [id, req.tenant.orgId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Sample not found' });
    }

    await logActivity(req, { action: 'deleted', entityType: 'sample', entityId: id, details: { summary: 'Sample deleted' } });

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting sample:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== URL IMPORT =====

// POST import product from URL — the product page importer has not been ported yet
router.post('/import-url', body(productImportUrlBody), async (req, res) => {
  res.status(501).json({ error: 'Import service not configured' });
});

// POST manual product entry with dimensions (for products without a URL)
router.post('/import-manual', body(productManualBody), async (req, res) => {
  try {
    const {
      name, furnitureType, vendorId, category,
      widthInches, depthInches, heightInches,
      colorHex, materialName, basePrice, description, imageUrl,
    } = req.body;

    const sku = `V-MAN-${Date.now().toString(36).toUpperCase()}`;

    const dimensions3d = {};
    if (widthInches) dimensions3d.widthFt = widthInches / 12;
    if (depthInches) dimensions3d.depthFt = depthInches / 12;
    if (heightInches) dimensions3d.heightFt = heightInches / 12;
    if (furnitureType) dimensions3d.furnitureType = furnitureType;
    if (colorHex) dimensions3d.colorHex = colorHex;

    const result = await req.tdb.query(
      `INSERT INTO oia_products (
        org_id, sku, name, category, description, "imageUrl",
        price_cents, "vendorId", width, depth, height, unit,
        "colorHex", material, dimensions
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'inches',$12,$13,$14) RETURNING ${PRODUCT_RETURNING}`,
      [
        req.tenant.orgId, sku, name, category || 'furniture', description ?? null, imageUrl ?? null,
        basePrice ?? null, vendorId ?? null, widthInches ?? null, depthInches ?? null, heightInches ?? null,
        colorHex ?? null, materialName ?? null, JSON.stringify(dimensions3d),
      ]
    );

    await logActivity(req, { action: 'created', entityType: 'product', entityId: result.rows[0].id, details: { source: 'import_manual', name } });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (fkViolation(error)) return res.status(400).json({ error: 'Vendor not found' });
    console.error('Error creating manual product:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ===== FAVORITES =====
// Favorites are private to the authenticated user (within their tenant).

// GET /api/products/favorites/ids — map of favorited product IDs by scope
router.get('/favorites/ids', async (req, res) => {
  try {
    const result = await req.tdb.query(
      `SELECT "productId" FROM oia_favorites WHERE org_id = $1 AND owner_user_id = $2`,
      [req.tenant.orgId, req.tenant.userId]
    );
    const products = {};
    for (const row of result.rows) {
      if (row.productId) products[row.productId] = ['personal'];
    }
    res.json({ products, tearSheets: {} });
  } catch (err) {
    console.error('Error fetching favorite IDs:', err);
    res.status(500).json({ error: 'Failed to fetch favorite IDs' });
  }
});

// GET /api/products/favorites — list full favorite objects
router.get('/favorites', async (req, res) => {
  try {
    const result = await req.tdb.query(
      `SELECT f.*, 'personal' AS scope, p.name as "productName", p.sku, p.category, ${dollarsSql('p.price_cents')} as price, p."imageUrl"
       FROM oia_favorites f
       LEFT JOIN oia_products p ON p.org_id = f.org_id AND f."productId" = p.id
       WHERE f.org_id = $1 AND f.owner_user_id = $2
       ORDER BY f."createdAt" DESC`,
      [req.tenant.orgId, req.tenant.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching favorites:', err);
    res.status(500).json({ error: 'Failed to fetch favorites' });
  }
});

// POST /api/products/favorites/toggle — add or remove a favorite
router.post('/favorites/toggle', body(favoriteToggleBody), async (req, res) => {
  try {
    const { productId } = req.body;
    const { orgId, userId } = req.tenant;

    const out = await req.tdb.tx(async (c) => {
      const existing = await c.query(
        `SELECT id FROM oia_favorites WHERE org_id = $1 AND owner_user_id = $2 AND "productId" = $3`,
        [orgId, userId, productId]
      );
      if (existing.rows.length > 0) {
        await c.query(`DELETE FROM oia_favorites WHERE id = $1 AND org_id = $2 AND owner_user_id = $3`, [existing.rows[0].id, orgId, userId]);
        return { action: 'removed', id: existing.rows[0].id };
      }
      const result = await c.query(
        `INSERT INTO oia_favorites (org_id, owner_user_id, "productId") VALUES ($1, $2, $3) RETURNING *`,
        [orgId, userId, productId]
      );
      return { action: 'added', favorite: result.rows[0] };
    });

    await logActivity(req, {
      action: out.action === 'added' ? 'created' : 'deleted',
      entityType: 'favorite',
      entityId: out.id ?? out.favorite?.id,
      details: { scope: 'personal' },
    });
    res.json(out);
  } catch (err) {
    if (fkViolation(err)) return res.status(400).json({ error: 'Product not found' });
    console.error('Error toggling favorite:', err);
    res.status(500).json({ error: 'Failed to toggle favorite' });
  }
});

// Root-level /:id — MUST be last to avoid catching /vendors, /selections, /samples as :id
router.get('/:id', productDetailHandler);

// ─── POST /api/products/:id/analyze-image ──────────────────────────
// Analyze a product's image: metadata, dominant colors, color harmony
// Uses ImageProcessor (Sharp) + ColorEngine (Chroma.js)
router.post('/:id/analyze-image', body(analyzeBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Product not found' });
  try {
    const product = await req.tdb.query(
      `SELECT * FROM oia_products WHERE id = $1 AND org_id = $2`, [id, req.tenant.orgId]
    );
    if (product.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const record = product.rows[0];
    const imageUrl = record.imageUrl || record.thumbnailUrl;
    if (!imageUrl) {
      return res.status(400).json({ error: 'Product has no image' });
    }

    const { ImageProcessor } = await import('@openscaffold/integrations/imaging');
    const { ColorEngine } = await import('@openscaffold/integrations/color');

    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) return res.status(400).json({ error: 'Could not fetch product image' });
    const buffer = Buffer.from(await imgRes.arrayBuffer());

    const [meta, colors] = await Promise.all([
      ImageProcessor.metadata(buffer),
      ImageProcessor.dominantColors(buffer, { count: 6 }).catch(() => []),
    ]);

    // Enrich colors with harmony + accessibility
    const enrichedColors = colors.map(c => {
      const hex = c.hex || c;
      try {
        return {
          hex,
          population: c.population || null,
          harmonies: ColorEngine.harmony(hex, 'analogous'),
          contrastOnWhite: ColorEngine.contrastRatio(hex, '#FFFFFF'),
        };
      } catch { return { hex }; }
    });

    // Store analysis results
    await req.tdb.query(
      `UPDATE oia_products
       SET dimensions = COALESCE(dimensions, '{}'::jsonb) || $1::jsonb
       WHERE id = $2 AND org_id = $3`,
      [JSON.stringify({ imageAnalysis: { colors: enrichedColors, dimensions: { width: meta.width, height: meta.height } } }), id, req.tenant.orgId]
    );

    res.json({
      productId: record.id,
      image: { width: meta.width, height: meta.height, format: meta.format },
      dominantColors: enrichedColors,
    });
  } catch (error) {
    console.error('Product image analysis error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── POST /api/products/:id/generate-thumbnail ────────────────────
// Generate optimized thumbnail for a product image
router.post('/:id/generate-thumbnail', body(thumbnailBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Product not found' });
  try {
    const product = await req.tdb.query(
      `SELECT * FROM oia_products WHERE id = $1 AND org_id = $2`, [id, req.tenant.orgId]
    );
    if (product.rows.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const imageUrl = product.rows[0].imageUrl;
    if (!imageUrl) return res.status(400).json({ error: 'Product has no image' });

    const { ImageProcessor } = await import('@openscaffold/integrations/imaging');

    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) return res.status(400).json({ error: 'Could not fetch image' });
    const buffer = Buffer.from(await imgRes.arrayBuffer());

    const width = req.body.width || 300;
    const thumbnail = await ImageProcessor.thumbnail(buffer, {
      width,
      format: 'webp',
      quality: 80,
    });

    const thumbUrl = `data:image/webp;base64,${thumbnail.toString('base64')}`;

    await req.tdb.query(
      `UPDATE oia_products SET "thumbnailUrl" = $1 WHERE id = $2 AND org_id = $3`,
      [thumbUrl, id, req.tenant.orgId]
    );

    res.json({ productId: id, thumbnailUrl: thumbUrl, width });
  } catch (error) {
    console.error('Product thumbnail error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /send-approval-email — Send product selection approval email with branded template
router.post('/send-approval-email', body(approvalEmailBody), async (req, res) => {
  try {
    const { productName, productId, clientName, recipientEmail, approvalLink } = req.body;

    const { EmailBuilder } = await import('@openscaffold/integrations/email');

    const template = `
      <h2>Product Selection Approval Needed</h2>
      <p>Hello {{clientName}},</p>
      <p>Please review and approve the following product selection:</p>
      <p><strong>Product:</strong> {{productName}}</p>
      <p><a href="{{approvalLink}}" style="background: #4F46E5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Review & Approve</a></p>
      <p>Your approval is required to proceed with ordering. Review the specifications, pricing, and delivery timeline.</p>
      <p>Best regards,<br/>OpenInteriorDesign Team</p>
    `;

    const variables = {
      productName: productName,
      clientName: clientName || 'Client',
      approvalLink: approvalLink || `${process.env.APP_URL || 'http://localhost:5176'}/products/${productId}/approve`,
    };

    const { html } = EmailBuilder.interpolate(template, variables);

    res.json({
      success: true,
      html,
      subject: `Product Approval: ${productName}`,
      to: recipientEmail,
    });
  } catch (error) {
    console.error('Error rendering product approval email:', error);
    res.status(501).json({ error: 'Email service not configured' });
  }
});

export default router;
