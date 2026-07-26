import { api } from '@core/api/axios';

export const documentsService = {
  getDocuments: () => api.get('/driver/documents'),
  uploadDocument: (type: string, file: FormData) =>
    api.post(`/driver/documents/${type}`, file, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getDocumentStatus: (id: string) => api.get(`/driver/documents/${id}/status`),
};
