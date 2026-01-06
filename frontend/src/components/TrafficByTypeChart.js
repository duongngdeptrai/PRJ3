import { useEffect, useState } from "react";
import { getTrafficByType } from "../services/trafficService";
import socket from "../services/socket";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip
} from "recharts";

function TrafficByTypeChart() {
  const [data, setData] = useState([]);

  useEffect(() => {
    getTrafficByType().then(res => setData(res.data));

    socket.on("new-traffic", () => {
        getTrafficByType().then(res => setData(res.data));
    });

    return () => socket.off("new-traffic");
  }, []);

  return (
    <div>
      <h2>Xe theo loại</h2>
      <BarChart width={600} height={300} data={data}>
        <XAxis dataKey="_id" />
        <YAxis />
        <Tooltip />
        <Bar dataKey="total" />
      </BarChart>
    </div>
  );
}

export default TrafficByTypeChart;
