import mongoose from "mongoose";

const trafficSchema = new mongoose.Schema({
  intersectionId: String, // ngã tư nào
  lane: String,          // làn đường
  vehicleType: {
    type: String,
    enum: ["motorbike", "car", "bus", "truck"]
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model("Traffic", trafficSchema);
