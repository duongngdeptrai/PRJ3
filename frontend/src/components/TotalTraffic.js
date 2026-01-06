import { useEffect, useState } from "react";
import { getTotalTraffic } from "../services/trafficService";

function TotalTraffic() {
  const [total, setTotal] = useState(0);

  useEffect(() => {
    getTotalTraffic().then(res => setTotal(res.data.total));
  }, []);

  return (
    <div style={{ marginBottom: 20 }}>
      <h2>Tổng số xe</h2>
      <h1>{total}</h1>
    </div>
  );
}

export default TotalTraffic;
