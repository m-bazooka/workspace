import { createBrowserRouter } from "react-router";
import { StatusPage } from "@/features/system/StatusPage";

export const router = createBrowserRouter([{ path: "/", element: <StatusPage /> }]);
