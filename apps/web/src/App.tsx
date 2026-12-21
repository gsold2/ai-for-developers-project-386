import { Navigate, Route, Routes } from "react-router";
import { AdminBookingsPage } from "./pages/AdminBookingsPage";
import { AdminPage } from "./pages/AdminPage";
import { BookingCalendarPage } from "./pages/BookingCalendarPage";
import { BookingPage } from "./pages/BookingPage";
import { ConfirmationPage } from "./pages/ConfirmationPage";
import { HomePage } from "./pages/HomePage";
import { MyBookingsPage } from "./pages/MyBookingsPage";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/booking" element={<BookingPage />} />
      <Route path="/booking/:eventTypeId" element={<BookingCalendarPage />} />
      <Route path="/booking/:eventTypeId/confirmation" element={<ConfirmationPage />} />
      <Route path="/my-bookings" element={<MyBookingsPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/admin/bookings" element={<AdminBookingsPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
