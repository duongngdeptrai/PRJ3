import { useEffect, useState } from "react";
import { getTrafficByHour } from "../services/trafficService";
import socket from "../services/socket";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip
} from "recharts";

function TrafficByHourChart() {
  const [data, setData] = useState([]);

  useEffect(() => {
    getTrafficByHour().then(res => setData(res.data));
  }, []);

  return (
    <div>
      <h2>Xe theo giờ</h2>
      <LineChart width={600} height={300} data={data}>
        <XAxis dataKey="_id.hour" />
        <YAxis />
        <Tooltip />
        <Line dataKey="total" />
      </LineChart>
    </div>
  );
}

export default TrafficByHourChart;
