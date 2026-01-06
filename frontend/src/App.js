import { Layout, Row, Col } from "antd";
import TotalTrafficCard from "./components/TotalTrafficCard";
import TrafficByHourCard from "./components/TrafficByHourCard";
import TrafficByTypeCard from "./components/TrafficByTypeCard";

const { Header, Content } = Layout;

function App() {
  return (
    <Layout style={{ minHeight: "100vh" }}>
      <Header style={{ color: "white", fontSize: 20 }}>
        Hệ thống đếm lưu lượng xe – IoT
      </Header>

      <Content style={{ padding: 20 }}>
        <Row gutter={[16, 16]}>
          <Col span={8}>
            <TotalTrafficCard />
          </Col>

          <Col span={16}>
            <TrafficByHourCard />
          </Col>

          <Col span={24}>
            <TrafficByTypeCard />
          </Col>
        </Row>
      </Content>
    </Layout>
  );
}

export default App;
