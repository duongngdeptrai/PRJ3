import { Card } from "antd";
import { useEffect, useState, useCallback } from "react";
import { getTrafficByLaneRecent } from "../services/trafficService";
import socket from "../services/socket";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer
} from "recharts";

function TrafficByTypeCard() {
  const [data, setData] = useState([]);

  const fetchRecentLaneData = useCallback(() => {
    getTrafficByLaneRecent().then(res => setData(res.data));
  }, []);

  useEffect(() => {
    fetchRecentLaneData();

    socket.on("new-traffic", fetchRecentLaneData);

    const interval = setInterval(fetchRecentLaneData, 10 * 60 * 1000); // cập nhật mỗi 10 phút

    return () => {
      socket.off("new-traffic", fetchRecentLaneData);
      clearInterval(interval);
    };
  }, [fetchRecentLaneData]);

  // Format dữ liệu để hiển thị tên lane đẹp hơn
  const formatLaneName = (lane) => {
    const laneMap = {
      "dọc": "Làn đường dọc",
      "ngang": "Làn đường ngang"
    };
    return laneMap[lane] || lane;
  };

  const laneTotals = data.reduce((acc, item) => {
    acc[item._id] = item.flow ?? item.total ?? 0;
    return acc;
  }, {});

  const formattedData = ["dọc", "ngang"].map(lane => ({
    laneKey: lane,
    laneName: formatLaneName(lane),
    flow: laneTotals[lane] || 0
  }));

  return (
    <Card title="Lưu lượng (10 phút gần nhất)">
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={formattedData}>
          <XAxis dataKey="laneName" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="flow" name="Lưu lượng" fill="#1890ff" />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}

export default TrafficByTypeCard;
