import { Route, Routes } from "react-router";
import { Layout } from "./components/Layout";
import { GuestOnly, RequireAuth } from "./components/guards";
import { Empty } from "./components/ui";
import AboutModel from "./pages/AboutModel";
import { AppointmentDetail, Appointments, Reports } from "./pages/Appointments";
import Dashboard from "./pages/Dashboard";
import Home from "./pages/Home";
import Profile from "./pages/Profile";
import { AdminContent, AdminFeedback, AdminModeration, AdminOrders, AdminProducts, AdminSales, AdminUsers } from "./pages/admin/AdminPages";
import ForgotPassword from "./pages/auth/ForgotPassword";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import { ArticleDetail, Forum, ForumPost, Learn } from "./pages/community/Community";
import { MyArticles, PatientDetail, Patients, Slots } from "./pages/doctor/DoctorPages";
import Assessment from "./pages/patient/Assessment";
import AssessmentResult from "./pages/patient/AssessmentResult";
import { DoctorDetail, DoctorList } from "./pages/patient/Doctors";
import Feedback from "./pages/patient/Feedback";
import Remedies from "./pages/patient/Remedies";
import Wellness from "./pages/patient/Wellness";
import { CartPage, OrderDetail, Orders, ProductDetail, Shop } from "./pages/shop/ShopPages";

const patient = (el: React.ReactNode) => <RequireAuth roles={["PATIENT"]}>{el}</RequireAuth>;
const doctor = (el: React.ReactNode) => <RequireAuth roles={["DOCTOR"]}>{el}</RequireAuth>;
const admin = (el: React.ReactNode) => <RequireAuth roles={["ADMIN"]}>{el}</RequireAuth>;
const signedIn = (el: React.ReactNode) => <RequireAuth>{el}</RequireAuth>;

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<GuestOnly><Login /></GuestOnly>} />
        <Route path="register" element={<GuestOnly><Register /></GuestOnly>} />
        <Route path="forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />

        {/* public */}
        <Route path="assessment" element={<Assessment />} />
        <Route path="doctors" element={<DoctorList />} />
        <Route path="doctors/:id" element={<DoctorDetail />} />
        <Route path="shop" element={<Shop />} />
        <Route path="shop/:id" element={<ProductDetail />} />
        <Route path="remedies" element={<Remedies />} />
        <Route path="community" element={<Forum />} />
        <Route path="community/:id" element={<ForumPost />} />
        <Route path="learn" element={<Learn />} />
        <Route path="learn/:id" element={<ArticleDetail />} />
        <Route path="about-model" element={<AboutModel />} />

        {/* any signed-in user */}
        <Route path="dashboard" element={signedIn(<Dashboard />)} />
        <Route path="profile" element={signedIn(<Profile />)} />
        <Route path="appointments" element={signedIn(<Appointments />)} />
        <Route path="appointments/:id" element={signedIn(<AppointmentDetail />)} />
        <Route path="reports" element={signedIn(<Reports />)} />
        <Route path="assessment/:id" element={signedIn(<AssessmentResult />)} />

        {/* patient */}
        <Route path="wellness" element={patient(<Wellness />)} />
        <Route path="cart" element={patient(<CartPage />)} />
        <Route path="orders" element={patient(<Orders />)} />
        <Route path="orders/:id" element={signedIn(<OrderDetail />)} />
        <Route path="feedback" element={patient(<Feedback />)} />

        {/* doctor */}
        <Route path="doctor/slots" element={doctor(<Slots />)} />
        <Route path="doctor/patients" element={doctor(<Patients />)} />
        <Route path="doctor/patients/:id" element={doctor(<PatientDetail />)} />
        <Route path="doctor/articles" element={doctor(<MyArticles />)} />

        {/* admin */}
        <Route path="admin/users" element={admin(<AdminUsers />)} />
        <Route path="admin/products" element={admin(<AdminProducts />)} />
        <Route path="admin/orders" element={admin(<AdminOrders />)} />
        <Route path="admin/sales" element={admin(<AdminSales />)} />
        <Route path="admin/content" element={admin(<AdminContent />)} />
        <Route path="admin/moderation" element={admin(<AdminModeration />)} />
        <Route path="admin/feedback" element={admin(<AdminFeedback />)} />
        <Route path="admin/model" element={admin(<AboutModel />)} />

        <Route path="*" element={<Empty title="Page not found" />} />
      </Route>
    </Routes>
  );
}
