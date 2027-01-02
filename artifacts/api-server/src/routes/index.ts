import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import penggunaRouter from "./pengguna";
import mitraRouter from "./mitra";
import seedRouter from "./seed";
import chatRouter from "./chat";
import adminRouter from "./admin";
import pushRouter from "./push";
import merchantRouter from "./merchant";
import travelRouter from "./travel";
import assistantRouter from "./assistant";
import mapsRouter from "./maps";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/pengguna", penggunaRouter);
router.use("/mitra", mitraRouter);
router.use("/seed", seedRouter);
router.use("/chat", chatRouter);
router.use("/admin", adminRouter);
router.use("/push", pushRouter);
router.use("/merchant", merchantRouter);
router.use("/travel", travelRouter);
router.use("/assistant", assistantRouter);
router.use(mapsRouter);

export default router;
