import axios from "axios";

const API = "http://localhost:5000/api/traffic";

export const getTotalTraffic = () =>
  axios.get(`${API}/total`);

export const getTrafficByHour = () =>
  axios.get(`${API}/by-hour`);

export const getTrafficByMinute = () =>
  axios.get(`${API}/by-minute`);

export const getTrafficByType = () =>
  axios.get(`${API}/by-type`);

export const getTrafficByLane = () =>
  axios.get(`${API}/by-lane`);

export const getTrafficByLaneRecent = () =>
  axios.get(`${API}/by-lane/recent`);

export const getTrafficByTimeRange = (params) =>
  axios.get(`${API}/by-time-range`, { params });