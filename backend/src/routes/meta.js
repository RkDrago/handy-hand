import { Router } from 'express'

import { CATEGORIES } from '../categories.js'
import { isCategory } from '../categories.js'

const router = Router()

/** Public: the frontend renders the category grid before sign-in. */
router.get('/categories', (req, res) => {
  res.set('Cache-Control', 'public, max-age=3600')
  res.json({
    categories: CATEGORIES.map(({ id, label, icon }) => ({ id, label, icon })),
  })
})

/** Public: validates a category id (used by the profile form as a fallback). */
router.get('/categories/:id', (req, res) => {
  const category = CATEGORIES.find((c) => c.id === req.params.id)
  if (!category || !isCategory(category.id)) {
    res.status(404).json({ error: 'Unknown category' })
    return
  }
  res.json({ category: { id: category.id, label: category.label, icon: category.icon } })
})

export default router
