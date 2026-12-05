const express = require('express');
const { uploadDocument, listDocuments, deleteDocument } = require('../controllers/documentController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', listDocuments);
router.post('/', uploadDocument);
router.delete('/:id', deleteDocument);

module.exports = router;
