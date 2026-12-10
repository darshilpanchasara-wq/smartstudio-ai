import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../../middleware/auth';
import { requireStudioAccess } from '../../middleware/role';
import { enforceStorageLimit } from '../../middleware/planLimits';
import {
  bulkPhotosHandler,
  enhancePhotoHandler,
  listPhotosHandler,
  reindexEventHandler,
  uploadChunkHandler,
  uploadPhotosHandler,
  uploadZipHandler,
} from './photo.controller';

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 50 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, and WebP images are permitted'));
      return;
    }
    cb(null, true);
  },
});

const zipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 },
});

const chunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

export const photoRouter = Router({ mergeParams: true });

photoRouter.use(authenticate, requireStudioAccess);

photoRouter.get('/', listPhotosHandler);
photoRouter.post('/upload', enforceStorageLimit, imageUpload.array('files', 50), uploadPhotosHandler);
photoRouter.post('/upload-zip', enforceStorageLimit, zipUpload.single('file'), uploadZipHandler);
photoRouter.post('/upload-chunk', enforceStorageLimit, chunkUpload.single('chunk'), uploadChunkHandler);
photoRouter.patch('/bulk', bulkPhotosHandler);
photoRouter.post('/reindex', reindexEventHandler);
photoRouter.post('/:photoId/enhance', enhancePhotoHandler);
