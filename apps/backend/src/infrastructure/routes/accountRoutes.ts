import { Router, Request, Response } from 'express';
import { ControllerFactory } from '../factories/ControllerFactory';
import { authenticate } from '../middleware/auth';
import { asyncHandler } from '@infrastructure/errors';

export const createAccountRoutes = (controllerFactory: ControllerFactory): Router => {
  const router = Router();

  router.use(authenticate);

  router.get(
    '/',
    asyncHandler(async (req: Request, res: Response) => {
      await controllerFactory.createAccountController(req.user?.userId || 'default').list(req, res);
    })
  );

  router.get(
    '/entities',
    asyncHandler(async (req: Request, res: Response) => {
      await controllerFactory
        .createAccountController(req.user?.userId || 'default')
        .entities(req, res);
    })
  );

  router.patch(
    '/:id',
    asyncHandler(async (req: Request, res: Response) => {
      await controllerFactory
        .createAccountController(req.user?.userId || 'default')
        .update(req, res);
    })
  );

  return router;
};
