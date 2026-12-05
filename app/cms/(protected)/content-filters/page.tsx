import { ContentFilters } from "@/components/ContentFilters";
import { createProtectedPage } from "@/components/ProtectedPage";
import { ROUTE_PATHS } from "@/services/constant";

export default createProtectedPage(ContentFilters, ROUTE_PATHS.CONTENT_FILTERS);
