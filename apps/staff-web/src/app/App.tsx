import { useEffect } from "react";
import { RouterProvider } from "react-router";
import { startIdleWatch, useSession } from "../services/session/sessionStore";
import { ConfirmHost, Toasts } from "../ui/components/feedback";
import { Spinner } from "../ui/components/primitives";
import { router } from "./router";

export function App() {
  const status = useSession((s) => s.status);
  const init = useSession((s) => s.init);
  const logout = useSession((s) => s.logout);

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (status !== "authenticated") return undefined;
    return startIdleWatch(() => void logout("idle"));
  }, [status, logout]);

  if (status === "loading") {
    return (
      <div className="center-screen">
        <Spinner label="Ouverture de l'espace MusiKids…" />
      </div>
    );
  }
  return (
    <>
      <RouterProvider router={router} />
      <Toasts />
      <ConfirmHost />
    </>
  );
}
