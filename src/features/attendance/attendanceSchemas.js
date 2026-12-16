export const validateAttendanceRecords = (records) => {
  for (const record of records) {
    const reason = record.reason?.trim();
    if (!["PRESENT", "ABSENT", "LATE", "EXCUSED"].includes(record.status)) return "Select a valid attendance status.";
    if (reason && reason.length > 500) return "Reasons must be between 1 and 500 characters.";
    if (record.status !== "PRESENT" && (!reason || reason.length > 500)) {
      return `${record.status[0]}${record.status.slice(1).toLowerCase()} records require a reason between 1 and 500 characters.`;
    }
    if (record.status === "LATE" && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(record.arrival_time || "")) {
      return "Late records require a reason and arrival time in HH:mm or HH:mm:ss format.";
    }
    if (record.status !== "LATE" && record.arrival_time) return "Arrival time is only allowed for late records.";
  }
  return null;
};
