import { Card, Statistic } from "antd";
import { useEffect, useState } from "react";
import { getTotalTraffic } from "../services/trafficService";
import socket from "../services/socket";


function TotalTrafficCard() {
  const [total, setTotal] = useState(0);

  useEffect(() => {
    getTotalTraffic().then(res => setTotal(res.data.total));
    socket.on("new-traffic", () => {
        setTotal(prev => prev + 1);
    });
    return () => socket.off("new-traffic");
  }, []);

  return (
    <Card title="Tổng số xe">
      <Statistic value={total} suffix="xe" />
    </Card>
  );
}

export default TotalTrafficCard;
