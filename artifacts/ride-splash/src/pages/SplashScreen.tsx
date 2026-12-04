import { useEffect } from "react";
import { useLocation } from "wouter";
import { useGetMe } from "@workspace/api-client-react";

export default function SplashScreen() {
  const [, navigate] = useLocation();

  const { data, isError, isSuccess } = useGetMe({
    query: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  });

  useEffect(() => {
    if (isSuccess) {
      let role = (data as { role?: string } | undefined)?.role;
      try {
        const lastRole = localStorage.getItem("ride-last-role");
        if (lastRole === "pengguna" || lastRole === "mitra") role = lastRole;
      } catch {
        // Ignore unavailable local storage.
      }

      if (role === "pengguna") navigate("/dashboard/pengguna");
      else if (role === "mitra") navigate("/dashboard/mitra");
      else navigate("/login");
      return;
    }

    if (isError) navigate("/login");
  }, [isSuccess, isError, data, navigate]);

  // Android/TWA owns the single branded launch splash.
  // Do not render a second full-screen web splash here.
  return null;
}
