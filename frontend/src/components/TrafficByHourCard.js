import { Card, DatePicker, Select, Space, Button } from "antd";
import { useEffect, useState, useCallback, useRef } from "react";
import { getTrafficByTimeRange } from "../services/trafficService";
import socket from "../services/socket";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend
} from "recharts";

dayjs.extend(utc);
dayjs.extend(timezone);

const { RangePicker } = DatePicker;
const { Option } = Select;

function TrafficByHourCard() {
  const [data, setData] = useState([]);
  const [lanes, setLanes] = useState([]);
  const [dateRange, setDateRange] = useState(() => [dayjs().startOf("day"), dayjs().endOf("day")]);
  const [selectedTime, setSelectedTime] = useState(() => dayjs());
  const [groupBy, setGroupBy] = useState("minute");
  const [loading, setLoading] = useState(false);
  const fetchDataRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const isFetchingRef = useRef(false);

  // Màu sắc cho các lane khác nhau
  const colors = ["#1890ff", "#52c41a", "#faad14", "#f5222d", "#722ed1", "#13c2c2", "#eb2f96"];

  const pickerValueToDate = value => {
    if (!value) return null;
    if (typeof value?.toDate === "function") {
      return value.toDate();
    }
    return value instanceof Date ? new Date(value) : new Date(value);
  };

  // Đảm bảo luôn có giá trị mặc định phù hợp với chế độ hiện tại
  useEffect(() => {
    if (groupBy === "day") {
      if (!dateRange || dateRange.length !== 2) {
        setDateRange([dayjs().startOf("day"), dayjs().endOf("day")]);
      }
    } else if (!selectedTime) {
      setSelectedTime(dayjs());
    }
  }, [groupBy, dateRange, selectedTime]);

  // Format tên lane để hiển thị
  const formatLaneName = (lane) => {
    const laneMap = {
      "dọc": "Làn đường dọc",
      "ngang": "Làn đường ngang"
    };
    return laneMap[lane] || lane;
  };

  // Normalize lane: tất cả biến thể của north-south -> dọc, east-west -> ngang
  const normalizeLane = (lane) => {
    if (!lane) return "dọc"; // Mặc định
    
    const lowerLane = lane.toLowerCase();
    
    // Các biến thể của north-south -> dọc
    if (lowerLane === "north-south" || 
        lowerLane === "north_south" || 
        lowerLane === "northsouth" ||
        /^north.*south$/.test(lowerLane) ||
        /(north|south)/.test(lowerLane)) {
      return "dọc";
    }
    
    // Các biến thể của east-west -> ngang
    if (lowerLane === "east-west" || 
        lowerLane === "east_west" || 
        lowerLane === "eastwest" ||
        /^east.*west$/.test(lowerLane) ||
        /(east|west)/.test(lowerLane)) {
      return "ngang";
    }
    
    // Nếu đã là dọc hoặc ngang thì giữ nguyên
    if (lane === "dọc" || lane === "ngang") {
      return lane;
    }
    
    // Mặc định là dọc nếu không xác định được
    return "dọc";
  };

  // Helper: Convert local time sang UTC+7
  const toUTC7 = (date) => {
    const d = new Date(date);
    // Lấy local time và convert sang UTC+7
    const utc7 = dayjs(d).tz('Asia/Ho_Chi_Minh');
    return utc7.toDate();
  };

  // Helper: Tạo date ở UTC+7
  const createUTC7Date = (year, month, day, hour = 0, minute = 0) => {
    const utc7Str = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+07:00`;
    return dayjs(utc7Str).toDate();
  };

  const generateTimeSlots = (startTime, endTime, groupBy) => {
    const slots = [];
    // Convert sang UTC+7
    let current = dayjs(startTime).tz('Asia/Ho_Chi_Minh');
    const end = dayjs(endTime).tz('Asia/Ho_Chi_Minh');
    
    // Normalize về đầu đơn vị (UTC+7)
    if (groupBy === 'day') {
      current = current.startOf('day');
    } else if (groupBy === 'hour') {
      current = current.startOf('hour');
    } else { // minute
      current = current.startOf('minute');
    }
    
    while (current.isBefore(end) || current.isSame(end)) {
      slots.push(current.toDate());
      
      if (groupBy === 'day') {
        current = current.add(1, 'day');
      } else if (groupBy === 'hour') {
        current = current.add(1, 'hour');
      } else { // minute
        current = current.add(1, 'minute');
      }
    }
    
    return slots;
  };

  const formatTimeLabel = (date, groupBy) => {
    // Format theo UTC+7 (đã được convert từ backend)
    const utc7Date = dayjs(date).tz('Asia/Ho_Chi_Minh');
    
    const year = utc7Date.year();
    const month = String(utc7Date.month() + 1).padStart(2, '0');
    const day = String(utc7Date.date()).padStart(2, '0');
    const hour = String(utc7Date.hour()).padStart(2, '0');
    const minute = String(utc7Date.minute()).padStart(2, '0');
    
    if (groupBy === 'day') {
      return `${year}-${month}-${day}`;
    } else if (groupBy === 'hour') {
      return `${year}-${month}-${day} ${hour}:00`;
    } else {
      return `${year}-${month}-${day} ${hour}:${minute}`;
    }
  };

  const processData = useCallback((responseData) => {
    try {
      const { data: rawData, startTime, endTime, groupBy: groupByValue } = responseData;
      
      // Normalize tất cả lane về "dọc" hoặc "ngang"
      const normalizedData = rawData.map(item => ({
        ...item,
        normalizedLane: normalizeLane(item.lane)
      }));
      
      // Chỉ có 2 lane: "dọc" và "ngang"
      const standardLanes = ["dọc", "ngang"];
      setLanes(standardLanes);
      
      // Tạo map từ dữ liệu thực tế
      const dataMap = new Map();

      normalizedData.forEach(item => {
        const timeValue = item.timeValue ? new Date(item.timeValue) : new Date(item.time);
        // timeValue từ backend đã là UTC+7 (đã được convert trong backend)
        let normalizedTime = dayjs(timeValue).tz('Asia/Ho_Chi_Minh');
        
        // Normalize theo UTC+7
        if (groupByValue === 'day') {
          normalizedTime = normalizedTime.startOf('day');
        } else if (groupByValue === 'hour') {
          normalizedTime = normalizedTime.startOf('hour');
        } else {
          normalizedTime = normalizedTime.startOf('minute');
        }

        const timeLabel = formatTimeLabel(normalizedTime.toDate(), groupByValue);

        if (!dataMap.has(timeLabel)) {
          dataMap.set(timeLabel, {
            time: timeLabel,
            timeValue: normalizedTime.toDate(),
            dọc: 0,
            ngang: 0
          });
        }
        const entry = dataMap.get(timeLabel);
        const flowValue = item.flow ?? item.total ?? item.totalVehicles ?? 0;
        if (item.normalizedLane === "dọc") {
          entry.dọc += flowValue;
        } else if (item.normalizedLane === "ngang") {
          entry.ngang += flowValue;
        }
      });
      
      // Tạo đầy đủ các mốc thời gian liên tục
      let formattedData = [];
      
      // Convert startTime và endTime từ string sang Date nếu cần
      let start = startTime ? (startTime instanceof Date ? startTime : new Date(startTime)) : null;
      let end = endTime ? (endTime instanceof Date ? endTime : new Date(endTime)) : null;
      
      // Áp dụng giới hạn phạm vi theo groupBy chỉ để hiển thị
      // start và end từ backend đã là UTC+7
      if (start && end) {
        if (groupByValue === 'hour') {
          // Chỉ hiển thị các giờ trong ngày (từ 00:00 đến 23:59 UTC+7)
          const startUTC7 = dayjs(start).tz('Asia/Ho_Chi_Minh');
          const endUTC7 = dayjs(end).tz('Asia/Ho_Chi_Minh');
          start = startUTC7.startOf('day').toDate();
          end = endUTC7.endOf('day').toDate();
        }
        
        // Tạo đầy đủ các mốc thời gian liên tục trong khoảng đã chọn
        const timeSlots = generateTimeSlots(start, end, groupByValue);
        
        formattedData = timeSlots.map(slot => {
          const slotLabel = formatTimeLabel(slot, groupByValue);
          const matchedEntry = dataMap.get(slotLabel);
          
          if (matchedEntry) {
            return matchedEntry;
          }
          
          return {
            time: slotLabel,
            timeValue: slot,
            dọc: 0,
            ngang: 0
          };
        });
      } else {
        // Nếu không có startTime/endTime và là minute, không tạo quá nhiều mốc
        if (groupByValue === 'minute') {
          formattedData = Array.from(dataMap.values()).sort((a, b) => a.timeValue - b.timeValue);
        } else {
          // Với day và hour, vẫn tạo các mốc liên tục
          const entries = Array.from(dataMap.values());
          if (entries.length > 0) {
            entries.sort((a, b) => a.timeValue - b.timeValue);
            const minTime = entries[0].timeValue;
            const maxTime = entries[entries.length - 1].timeValue;
            
            // Giới hạn số lượng mốc thời gian để tránh lag
            const maxSlots = groupByValue === 'hour' ? 24 : 365;
            const timeSlots = generateTimeSlots(minTime, maxTime, groupByValue);
            const limitedSlots = timeSlots.slice(0, maxSlots);
            
            formattedData = limitedSlots.map(slot => {
              const slotLabel = formatTimeLabel(slot, groupByValue);
              const matchedEntry = dataMap.get(slotLabel);
              
              if (matchedEntry) {
                return matchedEntry;
              }
              
              return {
                time: slotLabel,
                timeValue: slot,
                dọc: 0,
                ngang: 0
              };
            });
          }
        }
      }
      
      setData(formattedData);
    } catch (error) {
      console.error('Error processing data:', error);
      setData([]);
    }
  }, []);
  
  const fetchData = useCallback(() => {
    if (isFetchingRef.current) return; // Tránh gọi nhiều lần đồng thời
    
    isFetchingRef.current = true;
    setLoading(true);
    const params = {
      groupBy: groupBy
    };

    let start = null;
    let end = null;

    if (groupBy === "day") {
      const rangeStart = pickerValueToDate(dateRange?.[0]) || dayjs();
      const rangeEnd = pickerValueToDate(dateRange?.[1]) || rangeStart;
      const startUTC7 = dayjs(rangeStart).tz('Asia/Ho_Chi_Minh');
      const endUTC7 = dayjs(rangeEnd).tz('Asia/Ho_Chi_Minh');
      start = startUTC7.startOf('day').toDate();
      end = endUTC7.endOf('day').toDate();
    } else if (groupBy === "hour") {
      // Theo giờ: các giờ trong ngày được chọn (UTC+7)
      const baseTime = pickerValueToDate(selectedTime) || dayjs();
      const baseUTC7 = dayjs(baseTime).tz('Asia/Ho_Chi_Minh');
      start = baseUTC7.startOf('day').toDate();
      end = baseUTC7.endOf('day').toDate();
    } else {
      // Theo phút: 15 phút trước và sau thời điểm được chọn (UTC+7)
      const baseTime = pickerValueToDate(selectedTime) || dayjs();
      const baseUTC7 = dayjs(baseTime).tz('Asia/Ho_Chi_Minh');
      start = baseUTC7.subtract(15, 'minute').startOf('minute').toDate();
      end = baseUTC7.add(15, 'minute').endOf('minute').toDate();
    }

    if (start && end) {
      params.startTime = start.toISOString();
      params.endTime = end.toISOString();
    }
    
    getTrafficByTimeRange(params)
      .then(res => {
        processData(res.data);
        setLoading(false);
        isFetchingRef.current = false;
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
        isFetchingRef.current = false;
      });
  }, [groupBy, dateRange, selectedTime, processData]);

  // Lưu fetchData vào ref để dùng trong socket listener
  useEffect(() => {
    fetchDataRef.current = fetchData;
  }, [fetchData]);

  // Gọi fetchData khi các tham số phụ thuộc thay đổi
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Setup socket listener một lần khi mount
  useEffect(() => {
    const handleNewTraffic = () => {
      // Debounce socket events để tránh gọi quá nhiều lần
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        // Luôn sử dụng ref để đảm bảo có function mới nhất
        if (fetchDataRef.current) {
          fetchDataRef.current();
        }
      }, 500); // Debounce 500ms để cập nhật nhanh hơn
    };

    socket.on("new-traffic", handleNewTraffic);

    return () => {
      socket.off("new-traffic", handleNewTraffic);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []); // Chỉ setup một lần khi mount

  const getTitle = () => {
    const groupByMap = {
      day: "ngày",
      hour: "giờ",
      minute: "phút"
    };
    return `Lưu lượng xe theo ${groupByMap[groupBy]}`;
  };

  return (
    <Card 
      title={getTitle()}
      extra={
        <Space wrap>
          {groupBy === "day" ? (
            <RangePicker
              format="DD/MM/YYYY"
              value={dateRange}
              onChange={(values) => setDateRange(values && values.length === 2 ? values : null)}
              placeholder={["Bắt đầu", "Kết thúc"]}
              allowClear
            />
          ) : (
            <DatePicker
              showTime
              format="DD/MM/YYYY HH:mm"
              value={selectedTime}
              onChange={setSelectedTime}
              placeholder="Chọn thời điểm"
            />
          )}
          <Select
            value={groupBy}
            onChange={setGroupBy}
            style={{ width: 140 }}
          >
            <Option value="day">Theo ngày</Option>
            <Option value="hour">Theo giờ</Option>
            <Option value="minute">Theo phút</Option>
          </Select>
          <Button onClick={fetchData} loading={loading}>
            Làm mới
          </Button>
        </Space>
      }
    >
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <XAxis 
            dataKey="time" 
            angle={-45}
            textAnchor="end"
            height={80}
            interval="preserveStartEnd"
          />
          <YAxis />
          <Tooltip />
          <Legend />
          {lanes.map((lane, index) => (
            <Line
              key={lane}
              type="monotone"
              dataKey={lane}
              stroke={colors[index % colors.length]}
              name={formatLaneName(lane)}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </Card>
  );
}

export default TrafficByHourCard;
