import express from 'express';
import { body, voteBody } from '../validation.js';

const router = express.Router();

// POST / - cast a vote
router.post('/', body(voteBody), async (req, res) => {
  const { design_id, stars } = req.body;
  const { orgId, userId } = req.tenant;

  try {
    const out = await req.tdb.tx(async (c) => {
      // Get design owner (within the tenant)
      const designResult = await c.query('SELECT user_id FROM odh_designs WHERE id = $1 AND org_id = $2', [design_id, orgId]);
      if (designResult.rows.length === 0) return { status: 404, error: 'Design not found' };

      // Prevent voting on own designs
      if (designResult.rows[0].user_id === userId) return { status: 400, error: 'Cannot vote on your own design' };

      // Insert vote with upsert
      const voteResult = await c.query(`
        INSERT INTO odh_votes (org_id, voter_id, design_id, stars)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (voter_id, design_id) DO UPDATE SET stars = $4
        RETURNING *
      `, [orgId, userId, design_id, stars]);

      // Calculate new average and update design score
      const scoreResult = await c.query(`
        SELECT AVG(stars) as avg_score, COUNT(*) as vote_count
        FROM odh_votes
        WHERE org_id = $1 AND design_id = $2
      `, [orgId, design_id]);

      const avgScore = parseFloat(scoreResult.rows[0].avg_score).toFixed(2);
      const voteCount = scoreResult.rows[0].vote_count;

      await c.query(`
        UPDATE odh_designs
        SET score = $1, vote_count = $2
        WHERE id = $3 AND org_id = $4
      `, [avgScore, voteCount, design_id, orgId]);

      return { status: 201, row: voteResult.rows[0] };
    });
    if (out.error) return res.status(out.status).json({ error: out.error });
    res.status(201).json(out.row);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit vote' });
  }
});

// GET /pending - get random unvoted designs
router.get('/pending', async (req, res) => {
  try {
    const result = await req.tdb.query(`
      SELECT d.*, c.title as challenge_title
      FROM odh_designs d
      JOIN odh_challenges c ON d.org_id = c.org_id AND d.challenge_id = c.id
      WHERE d.org_id = $1 AND d.user_id != $2 AND d.status = 'submitted'
        AND d.id NOT IN (SELECT design_id FROM odh_votes WHERE org_id = $1 AND voter_id = $2)
      ORDER BY RANDOM()
      LIMIT 5
    `, [req.tenant.orgId, req.tenant.userId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch designs' });
  }
});

export default router;
