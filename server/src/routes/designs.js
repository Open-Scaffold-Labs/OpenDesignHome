import express from 'express';
import { body, designCreateBody, designPatchBody, intId } from '../validation.js';

const router = express.Router();

// GET /my - list current user's designs
router.get('/my', async (req, res) => {
  try {
    const result = await req.tdb.query(`
      SELECT d.*, c.title as challenge_title
      FROM odh_designs d
      JOIN odh_challenges c ON d.org_id = c.org_id AND d.challenge_id = c.id
      WHERE d.org_id = $1 AND d.user_id = $2
      ORDER BY d.created_at DESC
    `, [req.tenant.orgId, req.tenant.userId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch designs' });
  }
});

// GET /challenge/:challengeId - all designs for a challenge
router.get('/challenge/:challengeId', async (req, res) => {
  const challengeId = intId(req.params.challengeId);
  if (!challengeId) return res.json([]);
  try {
    const result = await req.tdb.query(`
      SELECT d.*,
        (SELECT COUNT(*) FROM odh_votes v WHERE v.org_id = d.org_id AND v.design_id = d.id) as vote_count
      FROM odh_designs d
      WHERE d.org_id = $1 AND d.challenge_id = $2 AND d.status = 'submitted'
      ORDER BY d.score DESC
    `, [req.tenant.orgId, challengeId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch designs' });
  }
});

// GET /:id - single design detail
router.get('/:id', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Design not found' });
  try {
    const result = await req.tdb.query(`
      SELECT d.*,
        (SELECT COUNT(*) FROM odh_votes v WHERE v.org_id = d.org_id AND v.design_id = d.id) as vote_count,
        (SELECT AVG(stars) FROM odh_votes v WHERE v.org_id = d.org_id AND v.design_id = d.id) as avg_rating
      FROM odh_designs d
      WHERE d.org_id = $1 AND d.id = $2
    `, [req.tenant.orgId, id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Design not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch design' });
  }
});

// POST / - submit a design
router.post('/', body(designCreateBody), async (req, res) => {
  const { title, challenge_id, design_data } = req.body;
  try {
    const result = await req.tdb.query(`
      INSERT INTO odh_designs (org_id, user_id, challenge_id, title, design_data)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [req.tenant.orgId, req.tenant.userId, challenge_id, title ?? null, JSON.stringify(design_data)]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    // The composite (org_id, challenge_id) foreign key rejects challenges outside the tenant.
    if (err.code === '23503') return res.status(400).json({ error: 'Challenge not found' });
    console.error(err);
    res.status(500).json({ error: 'Failed to submit design' });
  }
});

// PATCH /:id - update design
router.patch('/:id', body(designPatchBody), async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Design not found' });
  const { title, design_data } = req.body;
  try {
    const result = await req.tdb.query(`
      UPDATE odh_designs
      SET title = COALESCE($1, title),
          design_data = COALESCE($2::jsonb, design_data),
          updated_at = NOW()
      WHERE id = $3 AND org_id = $4 AND user_id = $5
      RETURNING *
    `, [title ?? null, design_data ? JSON.stringify(design_data) : null, id, req.tenant.orgId, req.tenant.userId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Design not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update design' });
  }
});

export default router;
