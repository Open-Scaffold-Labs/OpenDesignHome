import express from 'express';
import { body, profilePatchBody, intId } from '../validation.js';

const router = express.Router();

// GET / - current user's profile
router.get('/', async (req, res) => {
  const { orgId, userId } = req.tenant;
  try {
    const row = await req.tdb.tx(async (c) => {
      const result = await c.query(
        'SELECT * FROM odh_profiles WHERE user_id = $1 AND org_id = $2',
        [userId, orgId]
      );
      if (result.rows.length > 0) return result.rows[0];
      // Create profile if doesn't exist
      const createResult = await c.query(`
        INSERT INTO odh_profiles (org_id, user_id)
        VALUES ($1, $2)
        RETURNING *
      `, [orgId, userId]);
      return createResult.rows[0];
    });
    res.json(row);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

// PATCH / - update profile
router.patch('/', body(profilePatchBody), async (req, res) => {
  const { display_name, bio, avatar_url, favorite_style } = req.body;
  try {
    const result = await req.tdb.query(`
      UPDATE odh_profiles
      SET display_name = COALESCE($1, display_name),
          bio = COALESCE($2, bio),
          avatar_url = COALESCE($3, avatar_url),
          favorite_style = COALESCE($4, favorite_style)
      WHERE user_id = $5 AND org_id = $6
      RETURNING *
    `, [display_name ?? null, bio ?? null, avatar_url ?? null, favorite_style ?? null, req.tenant.userId, req.tenant.orgId]);

    res.json(result.rows[0] || { error: 'Profile not found' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// GET /:userId - public profile view (within the tenant)
router.get('/:userId', async (req, res) => {
  const userId = intId(req.params.userId);
  if (!userId) return res.status(404).json({ error: 'User profile not found' });
  try {
    const result = await req.tdb.query(
      'SELECT id, user_id, display_name, bio, avatar_url, reputation, designs_submitted, favorite_style FROM odh_profiles WHERE user_id = $1 AND org_id = $2',
      [userId, req.tenant.orgId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User profile not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

export default router;
