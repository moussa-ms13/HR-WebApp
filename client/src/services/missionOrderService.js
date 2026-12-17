import apiClient from './apiClient';

class MissionOrderService {
  static async getAll(
    page = 1,
    limit = 25,
    search = '',
    province = '',
    directorate = '',
    year = '',
    transport = '',
    employeeId = '',
    options = {}
  ) {
    const response = await apiClient.get('/mission-orders', {
      params: {
        page,
        limit,
        search,
        province,
        directorate,
        year,
        transport,
        employeeId,
      },
      signal: options?.signal,
    });
    return response.data;
  }

  static async getNextNumber(year) {
    const response = await apiClient.get('/mission-orders/next-number', {
      params: { year },
    });
    return response.data;
  }

  static async getById(id) {
    const response = await apiClient.get(`/mission-orders/${id}`);
    return response.data;
  }

  static async create(data) {
    const response = await apiClient.post('/mission-orders', data);
    return response.data;
  }

  static async update(id, data) {
    const response = await apiClient.put(`/mission-orders/${id}`, data);
    return response.data;
  }

  static async delete(id) {
    const response = await apiClient.delete(`/mission-orders/${id}`);
    return response.data;
  }
}

export default MissionOrderService;
