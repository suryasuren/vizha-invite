import { AdminLogin } from "@/features/admin/AdminLogin";
import { LoginView } from "@/features/login/LoginView";

export const metadata = { title: "Admin sign in — Vizha Invites" };

export default function AdminLoginPage() {
  return (
    <AdminLogin>
      <LoginView admin />
    </AdminLogin>
  );
}
