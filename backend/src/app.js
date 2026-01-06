import express from "express";
import cors from "cors";
import trafficRoute from "./routes/traffic.route.js";

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/traffic", trafficRoute);

export default app;
