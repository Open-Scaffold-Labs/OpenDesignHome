import express from 'express';

const router = express.Router();

// GET / - current weekly leaderboard top 50
router.get('/', async (req, res) => {
  try {
    const result = await req.tdb.query(`
      SELECT lb.*, u.username, u.name
      FROM odh_leaderboard lb
      JOIN odh_users u ON lb.org_id = u.org_id AND lb.user_id = u.id
      WHERE lb.org_id = $1 AND lb.period = 'weekly'
      ORDER BY lb.rank ASC
      LIMIT 50
    `, [req.tenant.orgId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

// GET /all-time - all-time top 50 by reputation
router.get('/all-time', async (req, res) => {
  try {
    const result = await req.tdb.query(`
      SELECT p.*, u.username, u.name
      FROM odh_profiles p
      JOIN odh_users u ON p.org_id = u.org_id AND p.user_id = u.id
      WHERE p.org_id = $1
      ORDER BY p.reputation DESC
      LIMIT 50
    `, [req.tenant.orgId]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch leaderboard' });
  }
});

export default router;
