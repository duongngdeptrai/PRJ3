import mongoose from "mongoose";
import dotenv from "dotenv";
import app from "./app.js";
import { createServer } from "http";
import { Server } from "socket.io";

dotenv.config();

// HTTP server
const httpServer = createServer(app);

// Socket server
const io = new Server(httpServer, {
  cors: {
    origin: "http://localhost:3000"
  }
});

// lưu io để dùng ở controller
app.set("io", io);

io.on("connection", socket => {
  console.log("Client connected:", socket.id);
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch(err => console.error(err));

const PORT = process.env.PORT || 5000;
httpServer.listen(PORT, () =>
  console.log(`Server running on port ${PORT}`)
);
