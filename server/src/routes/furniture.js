import express from 'express';
import { dollarsSql } from '../money.js';
import { intId } from '../validation.js';

const router = express.Router();

// Prices are stored as integer cents; the API keeps returning dollar fields (price_usd, retail_price).
const PRICE_COLS = `${dollarsSql('price_usd_cents')} AS price_usd, ${dollarsSql('retail_price_cents')} AS retail_price`;

// GET / - list all furniture with filters
router.get('/', async (req, res) => {
  const { category, style, search, brand } = req.query;
  try {
    const params = [req.tenant.orgId];
    let query = `SELECT *, ${PRICE_COLS} FROM odh_furniture WHERE org_id = $1 AND is_active = true`;

    if (category) {
      params.push(String(category));
      query += ` AND category = $${params.length}`;
    }
    if (style) {
      params.push(String(style));
      query += ` AND style = $${params.length}`;
    }
    if (brand) {
      params.push(String(brand));
      query += ` AND brand = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (name ILIKE $${params.length} OR brand ILIKE $${params.length} OR designer ILIKE $${params.length} OR material_name ILIKE $${params.length})`;
    }

    query += ' ORDER BY brand, price_usd_cents DESC';

    const result = await req.tdb.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch furniture' });
  }
});

// GET /brands - list all brands
router.get('/brands', async (req, res) => {
  try {
    const result = await req.tdb.query(`
      SELECT brand, COUNT(*) as count,
        ${dollarsSql('MIN(price_usd_cents)')} as min_price, ${dollarsSql('MAX(price_usd_cents)')} as max_price
      FROM odh_furniture WHERE org_id = $1 AND is_active = true AND brand IS NOT NULL
      GROUP BY brand ORDER BY brand
    `, [req.tenant.orgId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch brands' });
  }
});

// GET /:id - single furniture item
router.get('/:id', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Furniture not found' });
  try {
    const result = await req.tdb.query(
      `SELECT *, ${PRICE_COLS} FROM odh_furniture WHERE id = $1 AND org_id = $2`,
      [id, req.tenant.orgId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Furniture not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch furniture' });
  }
});

export default router;
