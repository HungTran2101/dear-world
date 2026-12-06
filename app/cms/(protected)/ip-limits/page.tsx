import { IpLimitsPage } from "@/components/IpLimits";
import { createProtectedPage } from "@/components/ProtectedPage";
import { ROUTE_PATHS } from "@/services/constant";

export default createProtectedPage(IpLimitsPage, ROUTE_PATHS.IP_LIMITS);
