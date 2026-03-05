const express = require('express');
const multer = require('multer');
const AssetController = require('../controllers/AssetController');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

// Asset endpoints
router.post('/upload', upload.single('file'), AssetController.upload);
router.get('/:id/download', AssetController.download);
router.head('/:id/download', AssetController.head);
router.post('/:id/publish', upload.single('file'), AssetController.publish);
router.post('/:id/token', AssetController.generateToken);
router.get('/private/:token', AssetController.getPrivate);
router.get('/public/:version_id', AssetController.getPublicVersion);
router.get('/:id/versions', AssetController.getVersions);
router.get('/:id', AssetController.getMetadata);
router.delete('/:id', AssetController.delete);

module.exports = router;
