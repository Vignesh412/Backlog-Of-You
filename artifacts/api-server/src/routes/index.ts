import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import itemsRouter from "./items";
import importsRouter from "./imports";
import youtubeOAuthRouter from "./youtube-oauth";
import rescueRouter from "./rescue";
import statsRouter from "./stats";
import researchRouter from "./research";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(itemsRouter);
router.use(importsRouter);
router.use(youtubeOAuthRouter);
router.use(rescueRouter);
router.use(statsRouter);
router.use(researchRouter);

export default router;
