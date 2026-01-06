import Traffic from "../models/traffic.model.js";

// nhận dữ liệu từ IoT
export const createTraffic = async (req, res) => {
  try {
    const traffic = await Traffic.create(req.body);

    // lấy io
    const io = req.app.get("io");

    // phát sự kiện realtime
    io.emit("new-traffic", traffic);

    res.status(201).json(traffic);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// nhận dữ liệu một loạt với số lượng từng loại xe
export const createTrafficBatch = async (req, res) => {
  try {
    const { intersectionId, lane, motorbike = 0, car = 0, bus = 0, truck = 0 } = req.body;

    if (!intersectionId || !lane) {
      return res.status(400).json({ error: "intersectionId và lane là bắt buộc" });
    }

    const vehicleTypes = ["motorbike", "car", "bus", "truck"];
    const counts = { motorbike, car, bus, truck };
    
    // Tạo mảng các bản ghi cần insert
    const trafficRecords = [];
    
    vehicleTypes.forEach(vehicleType => {
      const count = parseInt(counts[vehicleType]) || 0;
      for (let i = 0; i < count; i++) {
        trafficRecords.push({
          intersectionId,
          lane,
          vehicleType,
          timestamp: new Date()
        });
      }
    });

    if (trafficRecords.length === 0) {
      return res.status(400).json({ error: "Tổng số lượng xe phải lớn hơn 0" });
    }

    // Insert nhiều bản ghi cùng lúc
    const createdTraffic = await Traffic.insertMany(trafficRecords);

    // lấy io
    const io = req.app.get("io");

    // Phát sự kiện realtime cho từng bản ghi (hoặc có thể phát một lần cho batch)
    createdTraffic.forEach(traffic => {
      io.emit("new-traffic", traffic);
    });

    res.status(201).json({
      message: `Đã tạo ${createdTraffic.length} bản ghi`,
      count: createdTraffic.length,
      data: createdTraffic
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};

// frontend lấy dữ liệu
export const getAllTraffic = async (req, res) => {
  const data = await Traffic.find().sort({ timestamp: -1 });
  res.json(data);
};


export const getTotalTraffic = async (req, res) => {
  const total = await Traffic.countDocuments();
  res.json({ total });
};


export const getTrafficByType = async (req, res) => {
  const stats = await Traffic.aggregate([
    {
      $group: {
        _id: "$vehicleType",
        total: { $sum: 1 }
      }
    }
  ]);
  res.json(stats);
};


export const getTrafficByHour = async (req, res) => {
  const stats = await Traffic.aggregate([
    {
      $group: {
        _id: { hour: { $hour: "$timestamp" } },
        total: { $sum: 1 }
      }
    },
    { $sort: { "_id.hour": 1 } }
  ]);
  res.json(stats);
};


export const getTrafficByMinute = async (req, res) => {
  const stats = await Traffic.aggregate([
    {
      $addFields: {
        normalizedLane: {
          $switch: {
            branches: [
              // Các biến thể của north-south -> dọc
              { case: { $eq: [{ $toLower: "$lane" }, "north-south"] }, then: "dọc" },
              { case: { $eq: [{ $toLower: "$lane" }, "north_south"] }, then: "dọc" },
              { case: { $eq: [{ $toLower: "$lane" }, "northsouth"] }, then: "dọc" },
              // Các biến thể của east-west -> ngang
              { case: { $eq: [{ $toLower: "$lane" }, "east-west"] }, then: "ngang" },
              { case: { $eq: [{ $toLower: "$lane" }, "east_west"] }, then: "ngang" },
              { case: { $eq: [{ $toLower: "$lane" }, "eastwest"] }, then: "ngang" },
              // Giữ nguyên nếu đã là dọc hoặc ngang
              { case: { $eq: ["$lane", "dọc"] }, then: "dọc" },
              { case: { $eq: ["$lane", "ngang"] }, then: "ngang" }
            ],
            default: {
              // Nếu không match, kiểm tra chứa "north" hoặc "south" -> dọc
              $cond: {
                if: { $regexMatch: { input: { $toLower: { $ifNull: ["$lane", ""] } }, regex: "(north|south)" } },
                then: "dọc",
                else: {
                  // Nếu không match, kiểm tra chứa "east" hoặc "west" -> ngang
                  $cond: {
                    if: { $regexMatch: { input: { $toLower: { $ifNull: ["$lane", ""] } }, regex: "(east|west)" } },
                    then: "ngang",
                    else: "dọc" // Mặc định là dọc nếu không xác định được
                  }
                }
              }
            }
          }
        }
      }
    },
    {
      $addFields: {
        vehicleWeight: {
          $switch: {
            branches: [
              { case: { $eq: ["$vehicleType", "motorbike"] }, then: 1 },
              { case: { $eq: ["$vehicleType", "car"] }, then: 2 },
              { case: { $eq: ["$vehicleType", "bus"] }, then: 3 },
              { case: { $eq: ["$vehicleType", "truck"] }, then: 4 }
            ],
            default: 1
          }
        }
      }
    },
    {
      $group: {
        _id: {
          minute: { $minute: "$timestamp" },
          hour: { $hour: "$timestamp" },
          lane: "$normalizedLane"
        },
        flow: { $sum: "$vehicleWeight" },
        totalVehicles: { $sum: 1 }
      }
    },
    { $sort: { "_id.hour": 1, "_id.minute": 1 } }
  ]);
  
  // Format lại dữ liệu để dễ hiển thị
  const formatted = stats.map(item => ({
    time: `${String(item._id.hour).padStart(2, '0')}:${String(item._id.minute).padStart(2, '0')}`,
    lane: item._id.lane,
    flow: item.flow,
    total: item.totalVehicles
  }));
  
  res.json(formatted);
};


export const getTrafficByLane = async (req, res) => {
  const stats = await Traffic.aggregate([
    {
      $addFields: {
        normalizedLane: {
          $switch: {
            branches: [
              // Các biến thể của north-south -> dọc
              { case: { $eq: [{ $toLower: "$lane" }, "north-south"] }, then: "dọc" },
              { case: { $eq: [{ $toLower: "$lane" }, "north_south"] }, then: "dọc" },
              { case: { $eq: [{ $toLower: "$lane" }, "northsouth"] }, then: "dọc" },
              { case: { $regexMatch: { input: { $toLower: "$lane" }, regex: /^north.*south$/ } }, then: "dọc" },
              // Các biến thể của east-west -> ngang
              { case: { $eq: [{ $toLower: "$lane" }, "east-west"] }, then: "ngang" },
              { case: { $eq: [{ $toLower: "$lane" }, "east_west"] }, then: "ngang" },
              { case: { $eq: [{ $toLower: "$lane" }, "eastwest"] }, then: "ngang" },
              { case: { $regexMatch: { input: { $toLower: "$lane" }, regex: /^east.*west$/ } }, then: "ngang" },
              // Giữ nguyên nếu đã là dọc hoặc ngang
              { case: { $eq: ["$lane", "dọc"] }, then: "dọc" },
              { case: { $eq: ["$lane", "ngang"] }, then: "ngang" }
            ],
            default: {
              // Nếu không match, kiểm tra chứa "north" hoặc "south" -> dọc
              $cond: {
                if: { $regexMatch: { input: { $toLower: "$lane" }, regex: /(north|south)/ } },
                then: "dọc",
                else: {
                  // Nếu không match, kiểm tra chứa "east" hoặc "west" -> ngang
                  $cond: {
                    if: { $regexMatch: { input: { $toLower: "$lane" }, regex: /(east|west)/ } },
                    then: "ngang",
                    else: "dọc" // Mặc định là dọc nếu không xác định được
                  }
                }
              }
            }
          }
        }
      }
    },
    {
      $group: {
        _id: "$normalizedLane",
        total: { $sum: 1 }
      }
    }
  ]);
  res.json(stats);
};


export const getTrafficByLaneRecent = async (req, res) => {
  const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

  const stats = await Traffic.aggregate([
    {
      $match: {
        timestamp: { $gte: tenMinutesAgo }
      }
    },
    {
      $addFields: {
        normalizedLane: {
          $switch: {
            branches: [
              // Các biến thể của north-south -> dọc
              { case: { $eq: [{ $toLower: "$lane" }, "north-south"] }, then: "dọc" },
              { case: { $eq: [{ $toLower: "$lane" }, "north_south"] }, then: "dọc" },
              { case: { $eq: [{ $toLower: "$lane" }, "northsouth"] }, then: "dọc" },
              { case: { $regexMatch: { input: { $toLower: "$lane" }, regex: /^north.*south$/ } }, then: "dọc" },
              // Các biến thể của east-west -> ngang
              { case: { $eq: [{ $toLower: "$lane" }, "east-west"] }, then: "ngang" },
              { case: { $eq: [{ $toLower: "$lane" }, "east_west"] }, then: "ngang" },
              { case: { $eq: [{ $toLower: "$lane" }, "eastwest"] }, then: "ngang" },
              { case: { $regexMatch: { input: { $toLower: "$lane" }, regex: /^east.*west$/ } }, then: "ngang" },
              // Giữ nguyên nếu đã là dọc hoặc ngang
              { case: { $eq: ["$lane", "dọc"] }, then: "dọc" },
              { case: { $eq: ["$lane", "ngang"] }, then: "ngang" }
            ],
            default: {
              // Nếu không match, kiểm tra chứa "north" hoặc "south" -> dọc
              $cond: {
                if: { $regexMatch: { input: { $toLower: "$lane" }, regex: /(north|south)/ } },
                then: "dọc",
                else: {
                  // Nếu không match, kiểm tra chứa "east" hoặc "west" -> ngang
                  $cond: {
                    if: { $regexMatch: { input: { $toLower: "$lane" }, regex: /(east|west)/ } },
                    then: "ngang",
                    else: "dọc" // Mặc định là dọc nếu không xác định được
                  }
                }
              }
            }
          }
        }
      }
    },
    {
      $addFields: {
        vehicleWeight: {
          $switch: {
            branches: [
              { case: { $eq: ["$vehicleType", "motorbike"] }, then: 1 },
              { case: { $eq: ["$vehicleType", "car"] }, then: 2 },
              { case: { $eq: ["$vehicleType", "bus"] }, then: 3 },
              { case: { $eq: ["$vehicleType", "truck"] }, then: 4 }
            ],
            default: 1
          }
        }
      }
    },
    {
      $group: {
        _id: "$normalizedLane",
        flow: { $sum: "$vehicleWeight" },
        totalVehicles: { $sum: 1 }
      }
    }
  ]);

  res.json(stats);
};


export const getTrafficByTimeRange = async (req, res) => {
  try {
    const { startTime, endTime, groupBy } = req.query;
    
    // Validate groupBy
    const validGroupBy = ['day', 'hour', 'minute'];
    const groupByValue = validGroupBy.includes(groupBy) ? groupBy : 'minute';
    
    // Build match stage for time filter
    const matchStage = {};
    if (startTime || endTime) {
      matchStage.timestamp = {};
      if (startTime) {
        matchStage.timestamp.$gte = new Date(startTime);
      }
      if (endTime) {
        matchStage.timestamp.$lte = new Date(endTime);
      }
    }
    
    // Build group stage based on groupBy
    let groupId = {};
    let sortStage = {};
    
    // UTC+7 offset: 7 * 60 * 60 * 1000 = 25200000 milliseconds
    const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;
    
    if (groupByValue === 'day') {
      groupId = {
        year: { $year: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        month: { $month: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        day: { $dayOfMonth: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        lane: "$normalizedLane"
      };
      sortStage = { "_id.year": 1, "_id.month": 1, "_id.day": 1 };
    } else if (groupByValue === 'hour') {
      groupId = {
        year: { $year: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        month: { $month: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        day: { $dayOfMonth: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        hour: { $hour: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        lane: "$normalizedLane"
      };
      sortStage = { "_id.year": 1, "_id.month": 1, "_id.day": 1, "_id.hour": 1 };
    } else { // minute
      groupId = {
        year: { $year: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        month: { $month: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        day: { $dayOfMonth: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        hour: { $hour: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        minute: { $minute: { $add: ["$timestamp", UTC7_OFFSET_MS] } },
        lane: "$normalizedLane"
      };
      sortStage = { "_id.year": 1, "_id.month": 1, "_id.day": 1, "_id.hour": 1, "_id.minute": 1 };
    }
    
    const pipeline = [
      // Normalize lane
      {
        $addFields: {
          normalizedLane: {
            $switch: {
              branches: [
                { case: { $eq: [{ $toLower: "$lane" }, "north-south"] }, then: "dọc" },
                { case: { $eq: [{ $toLower: "$lane" }, "north_south"] }, then: "dọc" },
                { case: { $eq: [{ $toLower: "$lane" }, "northsouth"] }, then: "dọc" },
                { case: { $eq: [{ $toLower: "$lane" }, "east-west"] }, then: "ngang" },
                { case: { $eq: [{ $toLower: "$lane" }, "east_west"] }, then: "ngang" },
                { case: { $eq: [{ $toLower: "$lane" }, "eastwest"] }, then: "ngang" },
                { case: { $eq: ["$lane", "dọc"] }, then: "dọc" },
                { case: { $eq: ["$lane", "ngang"] }, then: "ngang" }
              ],
              default: {
                $cond: {
                  if: { $regexMatch: { input: { $toLower: { $ifNull: ["$lane", ""] } }, regex: "(north|south)" } },
                  then: "dọc",
                  else: {
                    $cond: {
                      if: { $regexMatch: { input: { $toLower: { $ifNull: ["$lane", ""] } }, regex: "(east|west)" } },
                      then: "ngang",
                      else: "dọc"
                    }
                  }
                }
              }
            }
          }
        }
      }
    ];

    pipeline.push({
      $addFields: {
        vehicleWeight: {
          $switch: {
            branches: [
              { case: { $eq: ["$vehicleType", "motorbike"] }, then: 1 },
              { case: { $eq: ["$vehicleType", "car"] }, then: 2 },
              { case: { $eq: ["$vehicleType", "bus"] }, then: 3 },
              { case: { $eq: ["$vehicleType", "truck"] }, then: 4 }
            ],
            default: 1
          }
        }
      }
    });
    
    // Add match stage if time filter exists
    if (Object.keys(matchStage).length > 0) {
      pipeline.push({ $match: matchStage });
    }
    
    // Add group stage
    pipeline.push({
      $group: {
        _id: groupId,
        flow: { $sum: "$vehicleWeight" },
        totalVehicles: { $sum: 1 }
      }
    });
    
    // Add sort stage
    pipeline.push({ $sort: sortStage });
    
    const stats = await Traffic.aggregate(pipeline);
    
    // Format data for frontend
    const formatted = stats.map(item => {
      let timeLabel = '';
      let timeValue = null;
      
      // Các giá trị year, month, day, hour, minute đã là UTC+7
      // Tạo Date object: tạo với UTC+7 time string rồi convert sang UTC Date
      // Cách đơn giản: tạo Date với UTC+7 values nhưng hiểu là UTC, rồi trừ 7 giờ
      if (groupByValue === 'day') {
        timeLabel = `${String(item._id.year)}-${String(item._id.month).padStart(2, '0')}-${String(item._id.day).padStart(2, '0')}`;
        // Tạo UTC date từ UTC+7 values: tạo với UTC+7 time rồi trừ 7 giờ
        const utc7Date = new Date(Date.UTC(item._id.year, item._id.month - 1, item._id.day, 0, 0, 0));
        timeValue = new Date(utc7Date.getTime() - 7 * 60 * 60 * 1000);
      } else if (groupByValue === 'hour') {
        timeLabel = `${String(item._id.year)}-${String(item._id.month).padStart(2, '0')}-${String(item._id.day).padStart(2, '0')} ${String(item._id.hour).padStart(2, '0')}:00`;
        const utc7Date = new Date(Date.UTC(item._id.year, item._id.month - 1, item._id.day, item._id.hour, 0, 0));
        timeValue = new Date(utc7Date.getTime() - 7 * 60 * 60 * 1000);
      } else {
        timeLabel = `${String(item._id.year)}-${String(item._id.month).padStart(2, '0')}-${String(item._id.day).padStart(2, '0')} ${String(item._id.hour).padStart(2, '0')}:${String(item._id.minute).padStart(2, '0')}`;
        const utc7Date = new Date(Date.UTC(item._id.year, item._id.month - 1, item._id.day, item._id.hour, item._id.minute, 0));
        timeValue = new Date(utc7Date.getTime() - 7 * 60 * 60 * 1000);
      }
      
      return {
        time: timeLabel,
        timeValue: timeValue,
        lane: item._id.lane,
        flow: item.flow,
        total: item.totalVehicles
      };
    });
    
    res.json({
      data: formatted,
      startTime: startTime ? new Date(startTime) : null,
      endTime: endTime ? new Date(endTime) : null,
      groupBy: groupByValue
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
};