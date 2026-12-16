import apiClient from "./client.js";
import { cleanAttendanceParams } from "./attendance.api.js";

export const communicationsApi = {
  createAnnouncement: (payload) =>
    apiClient.post("/communications/announcements", payload).then((response) => response.data),
  listAnnouncements: (params = {}) =>
    apiClient
      .get("/communications/announcements", { params: cleanAttendanceParams(params) })
      .then((response) => response.data),
  getAnnouncement: (announcementId) =>
    apiClient
      .get(`/communications/announcements/${encodeURIComponent(announcementId)}`)
      .then((response) => response.data),
  updateAnnouncement: (announcementId, payload) =>
    apiClient
      .patch(`/communications/announcements/${encodeURIComponent(announcementId)}`, payload)
      .then((response) => response.data),
  deleteAnnouncement: (announcementId) =>
    apiClient
      .delete(`/communications/announcements/${encodeURIComponent(announcementId)}`)
      .then((response) => response.data),
  publishAnnouncement: (announcementId) =>
    apiClient
      .post(`/communications/announcements/${encodeURIComponent(announcementId)}/publish`)
      .then((response) => response.data),
  withdrawAnnouncement: (announcementId, payload) =>
    apiClient
      .post(`/communications/announcements/${encodeURIComponent(announcementId)}/withdraw`, payload)
      .then((response) => response.data),
  listRecipients: (announcementId, params = {}) =>
    apiClient
      .get(`/communications/announcements/${encodeURIComponent(announcementId)}/recipients`, {
        params: cleanAttendanceParams(params),
      })
      .then((response) => response.data),
  listNotifications: (params = {}) =>
    apiClient
      .get("/communications/notifications", { params: cleanAttendanceParams(params) })
      .then((response) => response.data),
  unreadCount: () =>
    apiClient.get("/communications/notifications/unread-count").then((response) => response.data),
  markNotificationRead: (notificationId) =>
    apiClient
      .post(`/communications/notifications/${encodeURIComponent(notificationId)}/read`, {})
      .then((response) => response.data),
  markAllNotificationsRead: () =>
    apiClient.post("/communications/notifications/read-all", {}).then((response) => response.data),
};
