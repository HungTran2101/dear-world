"use client";

import { Button } from "@/components/ui/button";

import { Dialog } from "@/components/ui/dialog";
import { GlassButton } from "@/components/ui/glass-button";
import { RefractiveGlass } from "@/components/ui/refractive-glass";
import { Info, X } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { memo } from "react";
import { EOX_CLOUDLESS_URL, EOX_PROVIDER_URL, EOX_SENTINEL_YEARS } from "./spaceStyle";

const OSM_URL = "https://www.openstreetmap.org/copyright";
const CARTO_URL = "https://carto.com/attribution/";
const OPENMAPTILES_URL = "https://openmaptiles.org/";
const OPEN_METEO_URL = "https://open-meteo.com/";
const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";

const Attribution = memo(function Attribution({ showSatelliteCredit }: { showSatelliteCredit: boolean }) {
  const t = useTranslations("map");
  const tClientAuth = useTranslations("clientAuth");
  const satelliteCredit = t.rich("attributionDetails.eox", {
    source: (chunks) => <a href={EOX_CLOUDLESS_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
    provider: (chunks) => <a href={EOX_PROVIDER_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
    years: EOX_SENTINEL_YEARS,
  });

  return (
    <Dialog.Root>
      <nav className="mapView-attribution" aria-label={t("attributionLabel")}>
        <div className="mapView-attributionLinks">
          <a href={OSM_URL} target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
          <a href={CARTO_URL} target="_blank" rel="noopener noreferrer">© CARTO</a>
          <a href={OPENMAPTILES_URL} target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>
          <a href={OPEN_METEO_URL} target="_blank" rel="noopener noreferrer">Open-Meteo</a>
          {showSatelliteCredit && (
            <a href={EOX_CLOUDLESS_URL} target="_blank" rel="noopener noreferrer">EOxCloudless</a>
          )}
        </div>
        <Dialog.Trigger asChild>
          <Button type="button" size="icon-xs" variant="ghost" className="mapView-attributionTrigger border-0" aria-label={t("attributionLabel")}>
            <Info className="size-3.5" aria-hidden="true" />
          </Button>
        </Dialog.Trigger>
      </nav>
      <Dialog.Portal>
        <Dialog.Overlay className="mapView-attributionOverlay" />
        <RefractiveGlass brightness={1.1}>
          <Dialog.Content className="mapView-attributionModal">
            <div className="mapView-attributionHeader">
              <Dialog.Title>{t("attributionLabel")}</Dialog.Title>
              <Dialog.Close asChild>
                <Button type="button" className="mapView-attributionClose" aria-label={t("attributionDetails.close")}>
                  <X size={20} className="size-5" aria-hidden="true" />
                </Button>
              </Dialog.Close>
            </div>
            <div className="mapView-attributionBody">
              <Dialog.Description>
                {t("attributionDetails.description")}
              </Dialog.Description>
              <section aria-labelledby="map-attribution-osm">
                <h3 id="map-attribution-osm">OpenStreetMap</h3>
                <p>{t.rich("attributionDetails.osm", {
                  source: (chunks) => <a href={OSM_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  license: (chunks) => <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">{chunks}</a>,
                })}</p>
              </section>
              <section aria-labelledby="map-attribution-carto">
                <h3 id="map-attribution-carto">CARTO</h3>
                <p>{t.rich("attributionDetails.carto", {
                  source: (chunks) => <a href={CARTO_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  schema: (chunks) => <a href={OPENMAPTILES_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  codeLicense: (chunks) => <a href="https://github.com/CartoDB/basemap-styles/blob/master/LICENSE.md" target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  license: (chunks) => <a href={CC_BY_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  service: (chunks) => <a href="https://carto.com/legal/basemap-terms/" target="_blank" rel="noopener noreferrer">{chunks}</a>,
                })}</p>
              </section>
              <section aria-labelledby="map-attribution-eox">
                <h3 id="map-attribution-eox">EOxCloudless 2016</h3>
                <p>
                  {satelliteCredit}{" · "}
                  <a href={CC_BY_URL} target="_blank" rel="noopener noreferrer">CC BY 4.0</a>{" · "}
                  <a href="https://maps.eox.at/" target="_blank" rel="noopener noreferrer">EOX::Maps</a>
                </p>
              </section>
              <section aria-labelledby="map-attribution-weather">
                <h3 id="map-attribution-weather">Open-Meteo</h3>
                <p>{t.rich("attributionDetails.weather", {
                  source: (chunks) => <a href={OPEN_METEO_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  license: (chunks) => <a href={CC_BY_URL} target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  service: (chunks) => <a href="https://open-meteo.com/en/terms" target="_blank" rel="noopener noreferrer">{chunks}</a>,
                })}</p>
              </section>
              <section aria-labelledby="map-attribution-pngtree">
                <h3 id="map-attribution-pngtree">Pngtree</h3>
                <p>{t.rich("attributionDetails.clouds", {
                  source: (chunks) => <a href="https://pngtree.com/freepng/cloud-weather-climate_8186751.html" target="_blank" rel="noopener noreferrer">{chunks}</a>,
                  license: (chunks) => <a href="https://pngtree.com/legal/terms-of-license" target="_blank" rel="noopener noreferrer">{chunks}</a>,
                })}</p>
              </section>
              <section aria-labelledby="map-attribution-disclaimer">
                <h3 id="map-attribution-disclaimer">{t("attributionDetails.disclaimerTitle")}</h3>
                <p>{t("disclaimer")}</p>
              </section>
            </div>
            <div className="mapView-attributionFooter">
              <div className="mr-auto flex flex-col items-start gap-1 self-center pr-3 text-xs underline-offset-2">
                <a href="/third-party-notices.txt" target="_blank" rel="noopener noreferrer" className="underline">
                  {t("attributionDetails.thirdPartyNotices")}
                </a>
                <Link href="/privacy" target="_blank" rel="noopener noreferrer" prefetch={false} className="underline first-letter:uppercase">
                  {tClientAuth("privacyLink")}
                </Link>
              </div>
              <Dialog.Close asChild>
                <GlassButton type="button" primaryColor="darkBlue">{t("attributionDetails.close")}</GlassButton>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </RefractiveGlass>
      </Dialog.Portal>
    </Dialog.Root>
  );
});

export default Attribution;
