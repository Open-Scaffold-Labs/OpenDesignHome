import express from 'express';
import { body, challengeCreateBody, intId } from '../validation.js';

const router = express.Router();

// GET / - list active challenges
router.get('/', async (req, res) => {
  try {
    const result = await req.tdb.query(`
      SELECT c.*,
        COUNT(d.id) as entry_count
      FROM odh_challenges c
      LEFT JOIN odh_designs d ON d.org_id = c.org_id AND c.id = d.challenge_id
      WHERE c.org_id = $1 AND c.status = 'active'
      GROUP BY c.id
      ORDER BY c.ends_at ASC
    `, [req.tenant.orgId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch challenges' });
  }
});

// GET /:id - single challenge with top designs preview
router.get('/:id', async (req, res) => {
  const id = intId(req.params.id);
  if (!id) return res.status(404).json({ error: 'Challenge not found' });
  try {
    const { orgId } = req.tenant;
    const out = await req.tdb.tx(async (c) => {
      const challengeResult = await c.query(
        'SELECT * FROM odh_challenges WHERE id = $1 AND org_id = $2',
        [id, orgId]
      );
      if (challengeResult.rows.length === 0) return null;
      const designsResult = await c.query(`
        SELECT d.*,
          (SELECT COUNT(*) FROM odh_votes v WHERE v.org_id = d.org_id AND v.design_id = d.id) as vote_count
        FROM odh_designs d
        WHERE d.org_id = $2 AND d.challenge_id = $1 AND d.status = 'submitted'
        ORDER BY d.score DESC
        LIMIT 10
      `, [id, orgId]);
      return { challenge: challengeResult.rows[0], topDesigns: designsResult.rows };
    });
    if (!out) return res.status(404).json({ error: 'Challenge not found' });
    res.json(out);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch challenge' });
  }
});

// POST / - create challenge (tenant-scoped)
router.post('/', body(challengeCreateBody), async (req, res) => {
  const { title, description, room_type, difficulty, theme, ends_at } = req.body;
  try {
    const result = await req.tdb.query(`
      INSERT INTO odh_challenges (org_id, title, description, room_type, difficulty, theme, ends_at)
      VALUES ($1, $2, $3, $4, COALESCE($5, 'casual'), $6, $7)
      RETURNING *
    `, [req.tenant.orgId, title, description ?? null, room_type, difficulty ?? null, theme ?? null, ends_at]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create challenge' });
  }
});

export default router;
