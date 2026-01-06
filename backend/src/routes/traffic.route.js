import express from "express";
import {
  createTraffic,
  createTrafficBatch,
  getAllTraffic,
  getTotalTraffic,
  getTrafficByType,
  getTrafficByHour,
  getTrafficByLane,
  getTrafficByLaneRecent,
  getTrafficByMinute,
  getTrafficByTimeRange
} from "../controllers/traffic.controller.js";

const router = express.Router();

router.post("/", createTraffic);
router.post("/batch", createTrafficBatch);
router.get("/", getAllTraffic);
router.get("/total", getTotalTraffic);
router.get("/by-type", getTrafficByType);
router.get("/by-hour", getTrafficByHour);
router.get("/by-lane", getTrafficByLane);
router.get("/by-lane/recent", getTrafficByLaneRecent);
router.get("/by-minute", getTrafficByMinute);
router.get("/by-time-range", getTrafficByTimeRange);

export default router;
