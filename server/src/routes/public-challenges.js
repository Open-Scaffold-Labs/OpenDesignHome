import express from 'express';

const router = express.Router();

// GET / - active challenges (no auth needed; served from the default tenant)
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

export default router;
