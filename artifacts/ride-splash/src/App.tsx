import { useEffect, useState } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useGetMe } from "@workspace/api-client-react";
import RoleSelect from "@/pages/RoleSelect";
import AuthForm from "@/pages/AuthForm";
import RegisterPengguna from "@/pages/RegisterPengguna";
import RegisterMitra from "@/pages/RegisterMitra";
import RegisterMerchant from "@/pages/RegisterMerchant";
import DashboardPengguna from "@/pages/DashboardPengguna";
import DashboardMitra from "@/pages/DashboardMitra";
import DashboardMerchant from "@/pages/DashboardMerchant";
import OrderBengkel from "@/pages/OrderBengkel";
import OrderElektronik from "@/pages/OrderElektronik";
import OrderCuci from "@/pages/OrderCuci";
import OrderBarber from "@/pages/OrderBarber";
import OrderInspeksi from "@/pages/OrderInspeksi";
import OrderTowing from "@/pages/OrderTowing";
import OrderTrip from "@/pages/OrderTrip";
import OrderFood from "@/pages/OrderFood";
import ReviewPage from "@/pages/ReviewPage";
import KebijakanPrivasiPengguna from "@/pages/KebijakanPrivasiPengguna";
import KebijakanPrivasiMitra from "@/pages/KebijakanPrivasiMitra";
import SyaratKetentuanPengguna from "@/pages/SyaratKetentuanPengguna";
import SyaratKetentuanMitra from "@/pages/SyaratKetentuanMitra";
import TentangRide from "@/pages/TentangRide";
import KebijakanKomisi from "@/pages/KebijakanKomisi";
import TravelHub from "@/pages/TravelHub";

const queryClient = new QueryClient();

function InitialRoute() {
  const [, navigate] = useLocation();
  const { data, isError, isSuccess } = useGetMe({
    query: { retry: false, refetchOnWindowFocus: false },
  });

  useEffect(() => {
    if (!isSuccess && !isError) return;

    let destination = "/login";
    if (isSuccess && data) {
      let role = (data as { role?: string })?.role;
      try {
        const lastRole = localStorage.getItem("ride-last-role");
        if (lastRole === "pengguna" || lastRole === "mitra") role = lastRole;
      } catch {
        // Ignore unavailable local storage.
      }
      if (role === "pengguna") destination = "/dashboard/pengguna";
      else if (role === "mitra") destination = "/dashboard/mitra";
    }

    navigate(destination);
    // The static HTML boot splash is the only launch splash. Keep it visible
    // while the session is checked, then reveal the destination underneath.
    document.getElementById("boot-splash")?.classList.add("boot-splash-hidden");
  }, [isSuccess, isError, data, navigate]);

  return null;
}

function MitraDashboardRouter() {
  const [, navigate] = useLocation();
  const [showGeneralDashboard, setShowGeneralDashboard] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/mitra/dashboard", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          navigate("/login/form?role=mitra");
          throw new Error("Sesi mitra tidak aktif");
        }
        if (!response.ok) throw new Error("Gagal memuat profil mitra");
        return response.json();
      })
      .then((profile) => {
        if (cancelled) return;
        const serviceType = String(profile?.serviceType ?? "").trim().toLowerCase();
        if (serviceType === "travel") navigate("/mitra/travel");
        else if (serviceType === "rental") navigate("/mitra/rental");
        else setShowGeneralDashboard(true);
      })
      .catch(() => {
        if (!cancelled) setShowGeneralDashboard(true);
      });

    return () => { cancelled = true; };
  }, [navigate]);

  return <DashboardMitra />;
}

function RegisterFormRouter() {
  const search = typeof window !== "undefined" ? window.location.search : "";
  const role = new URLSearchParams(search).get("role");
  if (role === "pengguna") return <RegisterPengguna />;
  if (role === "mitra") return <RegisterMitra />;
  if (role === "merchant") return <RegisterMerchant />;
  return <AuthForm mode="register" />;
}

function UserThemeManager() {
  const [path] = useLocation();

  useEffect(() => {
    const isUserFacingRoute =
      path === "/dashboard/pengguna" ||
      path.startsWith("/order/") ||
      path === "/travel" ||
      path === "/rental" ||
      path.startsWith("/review/") ||
      path === "/kebijakan-privasi" ||
      path === "/syarat-ketentuan" ||
      path === "/tentang-ride";

    const applyTheme = () => {
      let darkModeEnabled = false;
      try {
        darkModeEnabled = localStorage.getItem("ride-user-dark-mode") === "true";
      } catch {
        // Keep the default light theme when local storage is unavailable.
      }

      const useDarkTheme = isUserFacingRoute && darkModeEnabled;
      document.documentElement.dataset.rideUserTheme = useDarkTheme ? "dark" : "light";
      document.documentElement.style.colorScheme = useDarkTheme ? "dark" : "light";
    };

    applyTheme();
    window.addEventListener("ride-user-theme-change", applyTheme);
    return () => window.removeEventListener("ride-user-theme-change", applyTheme);
  }, [path]);

  return null;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={InitialRoute} />
      <Route path="/login">
        <RoleSelect mode="login" />
      </Route>
      <Route path="/register">
        <RoleSelect mode="register" />
      </Route>
      <Route path="/login/form">
        <AuthForm mode="login" />
      </Route>
      <Route path="/register/form" component={RegisterFormRouter} />
      <Route path="/register/merchant" component={RegisterMerchant} />
      <Route path="/dashboard/pengguna" component={DashboardPengguna} />
      <Route path="/dashboard/mitra" component={MitraDashboardRouter} />
      <Route path="/dashboard/merchant" component={DashboardMerchant} />
      <Route path="/order/bengkel" component={OrderBengkel} />
      <Route path="/order/elektronik" component={OrderElektronik} />
      <Route path="/order/cuci" component={OrderCuci} />
      <Route path="/order/barber" component={OrderBarber} />
      <Route path="/order/inspeksi" component={OrderInspeksi} />
      <Route path="/order/towing" component={OrderTowing} />
      <Route path="/order/goride" component={() => <OrderTrip svc="goride" />} />
      <Route path="/order/gocar" component={() => <OrderTrip svc="gocar" />} />
      <Route path="/order/gosend" component={() => <OrderTrip svc="gosend" />} />
      <Route path="/order/goshop" component={() => <OrderTrip svc="goshop" />} />
      <Route path="/order/gofood" component={OrderFood} />
      <Route path="/review/:orderId" component={ReviewPage} />
      <Route path="/kebijakan-privasi" component={KebijakanPrivasiPengguna} />
      <Route path="/kebijakan-privasi-mitra" component={KebijakanPrivasiMitra} />
      <Route path="/syarat-ketentuan" component={SyaratKetentuanPengguna} />
      <Route path="/syarat-ketentuan-mitra" component={SyaratKetentuanMitra} />
      <Route path="/tentang-ride" component={TentangRide} />
      <Route path="/travel">{() => <TravelHub />}</Route>
      <Route path="/rental">{() => <TravelHub />}</Route>
      <Route path="/mitra/travel">{() => <TravelHub />}</Route>
      <Route path="/mitra/rental">{() => <TravelHub />}</Route>
      <Route path="/kebijakan-komisi" component={KebijakanKomisi} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <UserThemeManager />
        <Router />
      </WouterRouter>
    </QueryClientProvider>
  );
}

export default App;
