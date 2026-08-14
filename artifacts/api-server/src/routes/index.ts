import { Router, type IRouter } from "express";
import healthRouter from "./health";
import itemsRouter from "./items";
import importsRouter from "./imports";
import rescueRouter from "./rescue";
import statsRouter from "./stats";

const router: IRouter = Router();

router.use(healthRouter);
router.use(itemsRouter);
router.use(importsRouter);
router.use(rescueRouter);
router.use(statsRouter);

export default router;
