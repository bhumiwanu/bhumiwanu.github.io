/* ========================================================
   BHUMIWANU — TOPONIM ENGINE V2.0
   Digital Land Information System of Wanurejo
   Marker Clustering | Popup | Filter | Query | Snapping
   ======================================================== */

(function (global) {
    "use strict";

    const DATA_URL = "./data/toponim_wanurejo.geojson";
    const LAYER_NAME = "Toponim Wanurejo";

    const CLUSTER_URL =
        "https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js";

    const CLUSTER_CSS =
        "https://cdn.jsdelivr.net/npm/leaflet.markercluster@1.5.3/dist/MarkerCluster.css";

    /* ====================================================
       1. KONFIGURASI SIMBOL
       ==================================================== */

    const SYMBOLS = {
        "Perekonomian dan Perdagangan": {
            color: "#D97706",
            icon: "fa-store"
        },
        "Pariwisata, Seni, dan Budaya": {
            color: "#0D9488",
            icon: "fa-camera"
        },
        "Peribadatan": {
            color: "#15803D",
            icon: "fa-place-of-worship"
        },
        "Pertahanan dan Keamanan": {
            color: "#475569",
            icon: "fa-shield-halved"
        },
        "Pendidikan dan IPTEK": {
            color: "#2563EB",
            icon: "fa-graduation-cap"
        },
        "Vegetasi dan Lahan Terbuka": {
            color: "#65A30D",
            icon: "fa-tree"
        },
        "Pemerintahan": {
            color: "#854D0E",
            icon: "fa-landmark"
        },
        "Sarana Kesehatan": {
            color: "#DC2626",
            icon: "fa-kit-medical"
        },
        "Industri": {
            color: "#7C3AED",
            icon: "fa-industry"
        },
        "Sosial": {
            color: "#DB2777",
            icon: "fa-users"
        }
    };

    const DEFAULT_SYMBOL = {
        color: "#68756D",
        icon: "fa-location-dot"
    };

    const FIELD_LABELS = {
        OBJECTID: "ID Objek",
        KLASIFIKAS: "Klasifikasi",
        JENIS_UTAM: "Kelompok Utama",
        JENIS: "Jenis Objek",
        KEGIATAN_O: "Kegiatan / Fungsi",
        NAMA_OBJEK: "Nama Objek"
    };

    const FILTER_FIELDS = [
        "KLASIFIKAS",
        "JENIS",
        "KEGIATAN_O"
    ];

    /* ====================================================
       2. FUNGSI PENDUKUNG
       ==================================================== */

    function escapeHTML(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function normalize(value) {
        return String(value ?? "")
            .trim()
            .toLocaleLowerCase("id-ID");
    }

    function displayValue(value) {
        return value === null ||
               value === undefined ||
               String(value).trim() === ""
            ? "Tidak tersedia"
            : String(value);
    }

    function categoryLabel(value) {
        return String(
            value || "Tidak terklasifikasi"
        ).replace(/^Toponim\s+/i, "").trim();
    }

    function getSymbol(category) {
        const key = Object.keys(SYMBOLS).find(
            name =>
                normalize(name) ===
                normalize(categoryLabel(category))
        );

        return key ? SYMBOLS[key] : DEFAULT_SYMBOL;
    }

    function validCoordinate(c) {
        return (
            Array.isArray(c) &&
            c.length >= 2 &&
            Number.isFinite(c[0]) &&
            Number.isFinite(c[1]) &&
            c[0] >= -180 &&
            c[0] <= 180 &&
            c[1] >= -90 &&
            c[1] <= 90
        );
    }

    function getCoordinates(feature) {
        const g = feature?.geometry;

        if (!g) return [];

        if (g.type === "Point") {
            return validCoordinate(g.coordinates)
                ? [g.coordinates.slice(0, 2)]
                : [];
        }

        if (
            g.type === "MultiPoint" &&
            Array.isArray(g.coordinates)
        ) {
            return g.coordinates
                .filter(validCoordinate)
                .map(c => c.slice(0, 2));
        }

        return [];
    }

    function getUniqueValues(features, field) {
        return [...new Set(
            features
                .map(f => f.properties?.[field])
                .filter(v =>
                    v !== null &&
                    v !== undefined &&
                    String(v).trim() !== ""
                )
                .map(String)
        )].sort((a, b) => a.localeCompare(b, "id"));
    }

    function countCategories(features) {
        const counts = new Map();

        features.forEach(feature => {
            const category = String(
                feature.properties?.KLASIFIKAS ||
                "Tidak terklasifikasi"
            );

            counts.set(
                category,
                (counts.get(category) || 0) + 1
            );
        });

        return [...counts.entries()]
            .map(([category, count]) => ({
                category,
                label: categoryLabel(category),
                count,
                color: getSymbol(category).color,
                icon: getSymbol(category).icon
            }))
            .sort((a, b) =>
                b.count - a.count ||
                a.label.localeCompare(b.label, "id")
            );
    }

    /* ====================================================
       3. LIBRARY MARKER CLUSTER
       ==================================================== */

    let clusterPromise = null;

    function loadClusterLibrary() {

        if (!global.L) {
            return Promise.reject(
                new Error("Leaflet belum tersedia.")
            );
        }

        if (!document.getElementById("bhumi-cluster-css")) {
            const css = document.createElement("link");

            css.id = "bhumi-cluster-css";
            css.rel = "stylesheet";
            css.href = CLUSTER_CSS;

            document.head.appendChild(css);
        }

        if (
            typeof global.L.markerClusterGroup === "function"
        ) {
            return Promise.resolve(true);
        }

        if (clusterPromise) return clusterPromise;

        clusterPromise = new Promise(resolve => {

            const script = document.createElement("script");

            script.id = "bhumi-cluster-script";
            script.src = CLUSTER_URL;
            script.async = true;

            let finished = false;

            function complete(success) {

                if (finished) return;

                finished = true;
                clearTimeout(timeout);

                if (!success) {
                    script.remove();

                    console.warn(
                        "[BHUMIWANU] Clustering tidak tersedia. " +
                        "Marker individual digunakan."
                    );
                }

                resolve(success);
            }

            const timeout = setTimeout(
                () => complete(false),
                12000
            );

            script.onload = () => {
                complete(
                    typeof global.L.markerClusterGroup ===
                    "function"
                );
            };

            script.onerror = () => complete(false);

            document.head.appendChild(script);
        });

        return clusterPromise;
    }

    /* ====================================================
       4. PEMUATAN GEOJSON
       ==================================================== */

    let cachedData = null;
    let pendingRequest = null;

    async function loadData(forceReload = false) {

        if (pendingRequest) return pendingRequest;

        if (cachedData && !forceReload) {
            return cachedData;
        }

        pendingRequest = (async () => {

            const response = await fetch(DATA_URL, {
                cache: "no-store"
            });

            if (!response.ok) {
                throw new Error(
                    "Gagal memuat Toponim Wanurejo. HTTP " +
                    response.status
                );
            }

            const data = await response.json();

            if (
                data.type !== "FeatureCollection" ||
                !Array.isArray(data.features)
            ) {
                throw new Error(
                    "Format dataset toponim tidak valid."
                );
            }

            const validFeatures = data.features.filter(
                f =>
                    f?.type === "Feature" &&
                    getCoordinates(f).length > 0
            );

            cachedData = {
                raw: data,
                features: validFeatures,
                total: data.features.length,
                valid: validFeatures.length,
                invalid:
                    data.features.length -
                    validFeatures.length
            };

            return cachedData;
        })();

        try {
            return await pendingRequest;
        } finally {
            pendingRequest = null;
        }
    }

    /* ====================================================
       5. MARKER INDIVIDUAL
       ==================================================== */

    function createMarkerIcon(category) {

        const symbol = getSymbol(category);

        return L.divIcon({
            className: "bhumi-toponim-marker",

            html: `
                <div
                    class="bt-marker-circle"
                    style="background:${symbol.color}"
                >
                    <i class="fa-solid ${symbol.icon}"></i>
                </div>
            `,

            iconSize: [26, 26],
            iconAnchor: [13, 13],
            popupAnchor: [0, -15],
            tooltipAnchor: [0, -15]
        });
    }

    /* ====================================================
       6. MARKER CLUSTER
       ==================================================== */

    function createClusterIcon(cluster) {

        const count = cluster.getChildCount();

        let size = 36;
        let color = "#376B51";

        if (count >= 10) {
            size = 42;
            color = "#20563C";
        }

        if (count >= 30) {
            size = 48;
            color = "#092E20";
        }

        return L.divIcon({
            className: "bhumi-cluster-icon",

            html: `
                <div
                    class="bt-cluster-circle"
                    style="
                        width:${size}px;
                        height:${size}px;
                        background:${color};
                    "
                    title="${count} objek toponim"
                >
                    <span>${count}</span>
                </div>
            `,

            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2]
        });
    }

    function createMarkerGroup() {

        if (
            typeof L.markerClusterGroup !== "function"
        ) {
            return L.featureGroup();
        }

        return L.markerClusterGroup({

            showCoverageOnHover: false,
            zoomToBoundsOnClick: true,
            spiderfyOnMaxZoom: true,
            spiderfyDistanceMultiplier: 1.5,
            removeOutsideVisibleBounds: true,
            animate: false,

            maxClusterRadius: zoom => {
                if (zoom < 15) return 65;
                if (zoom < 17) return 48;
                if (zoom < 19) return 32;
                return 22;
            },

            spiderLegPolylineOptions: {
                weight: 1.5,
                color: "#D5C3A0",
                opacity: 0.85
            },

            iconCreateFunction: createClusterIcon
        });
    }

    /* ====================================================
       7. POPUP INFORMASI
       ==================================================== */

    function createPopup(feature) {

        const p = feature.properties || {};
        const symbol = getSymbol(p.KLASIFIKAS);

        const name = escapeHTML(
            p.NAMA_OBJEK || "Objek Toponim"
        );

        const classification = escapeHTML(
            categoryLabel(p.KLASIFIKAS)
        );

        const type = escapeHTML(
            displayValue(p.JENIS)
        );

        const activity = escapeHTML(
            displayValue(p.KEGIATAN_O)
        );

        const detailRows = Object.entries(p)
            .map(([key, value]) => `
                <div class="bt-detail-row">

                    <span>
                        ${escapeHTML(
                            FIELD_LABELS[key] || key
                        )}
                    </span>

                    <strong>
                        ${escapeHTML(displayValue(value))}
                    </strong>

                </div>
            `).join("");

        const container = document.createElement("div");

        container.className = "bt-popup";

        container.innerHTML = `

            <div class="bt-popup-heading">

                <div
                    class="bt-popup-icon"
                    style="background:${symbol.color}"
                >
                    <i class="fa-solid ${symbol.icon}"></i>
                </div>

                <div class="bt-popup-title">

                    <div class="bt-eyebrow">
                        TOPONIM WANUREJO
                    </div>

                    <h3>${name}</h3>

                </div>

            </div>

            <div
                class="bt-category-label"
                style="
                    color:${symbol.color};
                    background:${symbol.color}12;
                "
            >
                ${classification}
            </div>

            <div class="bt-popup-info">

                <div class="bt-popup-row">

                    <span>Jenis objek</span>

                    <strong>${type}</strong>

                </div>

                <div class="bt-popup-row">

                    <span>Kegiatan</span>

                    <strong>${activity}</strong>

                </div>

            </div>

            <details class="bt-popup-details">

                <summary>
                    <i class="fa-solid fa-circle-info"></i>
                    Lihat informasi lengkap
                </summary>

                <div class="bt-popup-detail-body">
                    ${detailRows}
                </div>

            </details>

            <div class="bt-popup-footer">

                <i class="fa-solid fa-location-dot"></i>
                Desa Wanurejo, Borobudur

            </div>
        `;

        return container;
    }

    /* ====================================================
       8. PENCARIAN DAN FILTER
       ==================================================== */

    function filterFeatures(features, criteria = {}) {

        const keyword = normalize(criteria.search);

        return features.filter(feature => {

            const p = feature.properties || {};

            if (
                keyword &&
                !normalize(p.NAMA_OBJEK).includes(keyword)
            ) {
                return false;
            }

            for (const field of FILTER_FIELDS) {

                const value = criteria[field];

                if (
                    value !== undefined &&
                    value !== null &&
                    value !== "" &&
                    String(p[field] ?? "") !== String(value)
                ) {
                    return false;
                }
            }

            return true;
        });
    }

    /* ====================================================
       9. DESAIN ANTARMUKA
       ==================================================== */

    function injectStyles() {

        if (
            document.getElementById("bhumi-toponim-styles")
        ) {
            return;
        }

        const style = document.createElement("style");

        style.id = "bhumi-toponim-styles";

        style.textContent = `

            .bhumi-toponim-marker,
            .bhumi-cluster-icon {
                background: transparent !important;
                border: none !important;
            }

            .bt-marker-circle {
                width: 26px;
                height: 26px;
                border-radius: 50%;
                border: 2px solid #FFFFFF;
                box-sizing: border-box;
                display: flex;
                align-items: center;
                justify-content: center;
                color: #FFFFFF;
                font-size: 11px;
                box-shadow: 0 2px 7px rgba(0,0,0,.28);
                transition: transform .15s ease;
            }

            .bt-marker-circle:hover {
                transform: scale(1.15);
            }

            .bt-cluster-circle {
                border: 3px solid #D5C3A0;
                border-radius: 50%;
                display: flex;
                align-items: center;
                justify-content: center;
                box-sizing: border-box;
                color: #FFFFFF;
                font-family:
                    "Plus Jakarta Sans", Arial, sans-serif;
                font-weight: 800;
                font-size: 13px;
                box-shadow:
                    0 0 0 5px rgba(9,46,32,.19),
                    0 3px 12px rgba(0,0,0,.28);
                transition: transform .15s ease;
            }

            .bt-cluster-circle:hover {
                transform: scale(1.08);
            }

            .bt-popup,
            .bt-panel {
                font-family:
                    "Plus Jakarta Sans", Arial, sans-serif;
                color: #23372D;
            }

            .bt-popup {
                width: 245px;
                max-width: 100%;
                line-height: 1.5;
            }

            .bt-popup-heading {
                display: flex;
                gap: 11px;
                align-items: center;
                margin-bottom: 12px;
            }

            .bt-popup-icon {
                width: 39px;
                height: 39px;
                flex-shrink: 0;
                border-radius: 10px;
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 16px;
            }

            .bt-popup-title {
                min-width: 0;
                flex: 1;
            }

            .bt-eyebrow {
                font-size: 9px;
                font-weight: 800;
                letter-spacing: 1.1px;
                color: #68756D;
            }

            .bt-popup h3 {
                margin: 3px 0 0;
                color: #092E20;
                font-size: 15px;
                font-weight: 800;
                line-height: 1.4;
                overflow-wrap: anywhere;
            }

            .bt-category-label {
                display: block;
                padding: 7px 9px;
                margin: 8px 0 10px;
                border-radius: 6px;
                font-size: 10px;
                font-weight: 700;
                line-height: 1.5;
            }

            .bt-popup-info {
                border-top: 1px solid #E5E8E1;
            }

            .bt-popup-row,
            .bt-detail-row {
                display: grid;
                grid-template-columns: 82px minmax(0,1fr);
                gap: 9px;
                padding: 8px 0;
                border-bottom: 1px solid #E5E8E1;
                font-size: 11px;
            }

            .bt-popup-row span,
            .bt-detail-row span {
                color: #68756D;
            }

            .bt-popup-row strong,
            .bt-detail-row strong {
                color: #23372D;
                font-weight: 600;
                overflow-wrap: anywhere;
            }

            .bt-popup-details {
                margin-top: 12px;
                padding: 9px;
                background: #F4F3EE;
                border: 1px solid #DDE2D9;
                border-radius: 7px;
            }

            .bt-popup-details summary {
                font-size: 10px;
                font-weight: 700;
                color: #092E20;
                cursor: pointer;
                margin: 0;
                line-height: 1.5;
            }

            .bt-popup-detail-body {
                margin-top: 8px;
            }

            .bt-detail-row {
                font-size: 10px;
            }

            .bt-popup-footer {
                margin-top: 12px;
                color: #68756D;
                font-size: 9px;
            }

            .bt-panel {
                padding: 12px;
                background: #FFFFFF;
                border: 1px solid #DDE2D9;
                border-radius: 10px;
                box-sizing: border-box;
            }

            .bt-panel * {
                box-sizing: border-box;
            }

            .bt-panel h3 {
                font-size: 15px;
                margin: 5px 0 8px;
                color: #092E20;
                font-weight: 800;
            }

            .bt-description {
                font-size: 10px;
                color: #68756D;
                line-height: 1.7;
                margin: 0 0 10px;
            }

            .bt-toggle {
                display: flex;
                gap: 8px;
                align-items: center;
                font-size: 11px;
                font-weight: 600;
                margin: 12px 0;
            }

            .bt-toggle input {
                accent-color: #092E20;
            }

            .bt-field {
                margin: 9px 0;
            }

            .bt-field label {
                display: block;
                font-size: 10px;
                font-weight: 700;
                margin-bottom: 5px;
            }

            .bt-field input,
            .bt-field select {
                width: 100%;
                padding: 9px;
                border: 1px solid #DDE2D9;
                border-radius: 7px;
                font-family: inherit;
                font-size: 11px;
                color: #23372D;
                background: #F9FAF7;
            }

            .bt-field input:focus,
            .bt-field select:focus {
                outline: 2px solid #D5C3A0;
                outline-offset: 1px;
            }

            .bt-stat-grid {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 7px;
                margin: 12px 0;
            }

            .bt-stat {
                background: #F4F3EE;
                border: 1px solid #E5E8E1;
                border-radius: 8px;
                padding: 10px;
            }

            .bt-stat strong {
                display: block;
                color: #092E20;
                font-size: 24px;
                font-weight: 800;
            }

            .bt-stat span {
                font-size: 9px;
                color: #68756D;
            }

            .bt-buttons {
                display: flex;
                gap: 7px;
                margin: 10px 0;
            }

            .bt-panel .bt-button {
                flex: 1;
                padding: 9px 5px;
                margin: 0;
                border-radius: 7px;
                border: 1px solid #092E20;
                background: #092E20;
                color: #FFFFFF;
                cursor: pointer;
                font-family: inherit;
                font-size: 10px;
                font-weight: 700;
            }

            .bt-panel .bt-button-secondary {
                background: #FFFFFF;
                color: #092E20;
                border-color: #DDE2D9;
            }

            .bt-button:disabled {
                opacity: .5;
                cursor: not-allowed;
            }

            .bt-section-title {
                margin: 12px 0 8px;
                font-size: 11px;
                font-weight: 700;
                color: #092E20;
                cursor: pointer;
            }

            .bt-legend-row {
                display: flex;
                align-items: center;
                gap: 7px;
                padding: 7px 0;
                font-size: 10px;
                border-bottom: 1px solid #EDF0EA;
            }

            .bt-legend-symbol {
                width: 23px;
                height: 23px;
                flex-shrink: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 50%;
                color: #FFFFFF;
                font-size: 10px;
            }

            .bt-legend-name {
                flex: 1;
                line-height: 1.5;
            }

            .bt-legend-count {
                font-size: 10px;
                font-weight: 800;
                color: #092E20;
            }

            .bt-results {
                max-height: 240px;
                overflow-y: auto;
            }

            .bt-panel .bt-result {
                display: flex;
                width: 100%;
                gap: 8px;
                align-items: center;
                padding: 9px 3px;
                margin: 0;
                background: transparent;
                border: none;
                border-bottom: 1px solid #E5E8E1;
                border-radius: 0;
                cursor: pointer;
                text-align: left;
                font-family: inherit;
                color: #23372D;
            }

            .bt-result:hover {
                background: #F4F3EE !important;
            }

            .bt-result-text {
                flex: 1;
                min-width: 0;
            }

            .bt-result-text strong {
                display: block;
                font-size: 10px;
                overflow-wrap: anywhere;
            }

            .bt-result-text small {
                display: block;
                color: #68756D;
                font-size: 9px;
                font-weight: 400;
                margin-top: 3px;
            }

            .bt-status {
                padding-top: 10px;
                margin-top: 8px;
                border-top: 1px solid #E5E8E1;
                font-size: 10px;
                line-height: 1.6;
                color: #68756D;
            }

            .bt-cluster-guide {
                padding: 9px;
                background: #EDF3EC;
                border-radius: 6px;
                color: #376B51;
                font-size: 9px;
                line-height: 1.6;
                margin: 10px 0;
            }

            .bt-map-tooltip {
                font-family:
                    "Plus Jakarta Sans", Arial, sans-serif;
                font-size: 10px;
                font-weight: 700;
                color: #092E20;
                padding: 6px 9px;
                border-radius: 6px;
                max-width: 230px;
                white-space: normal;
            }
        `;

        document.head.appendChild(style);
    }

    /* ====================================================
       10. KELAS PENGELOLA TOPONIM
       ==================================================== */

    class ToponimLayer {

        constructor(map, options = {}) {

            if (!map || !global.L) {
                throw new Error(
                    "Leaflet dan objek peta harus tersedia."
                );
            }

            this.map = map;

            this.options = {
                visible: true,
                fitOnLoad: false,
                labelZoom: 17,
                maxFitZoom: 18,
                onSelect: null,
                onChange: null,
                ...options
            };

            this.name = LAYER_NAME;
            this.features = [];
            this.filteredFeatures = [];
            this.markerIndex = new Map();

            this.dataset = null;
            this.panel = null;
            this.destroyed = false;

            this.criteria = {
                search: "",
                KLASIFIKAS: "",
                JENIS: "",
                KEGIATAN_O: ""
            };

            this.layer = createMarkerGroup();

            this.clusterEnabled =
                typeof this.layer.zoomToShowLayer ===
                "function";

            this.visible = Boolean(this.options.visible);

            injectStyles();

            if (this.visible) {
                this.layer.addTo(this.map);
            }

            this.zoomHandler = () => this.updateLabels();

            this.layerAddHandler = event => {

                if (event.layer === this.layer) {
                    this.visible = true;
                    this.renderPanel();
                    this.notifyChange();
                }
            };

            this.layerRemoveHandler = event => {

                if (event.layer === this.layer) {
                    this.visible = false;
                    this.renderPanel();
                    this.notifyChange();
                }
            };

            this.map.on("zoomend", this.zoomHandler);

            this.map.on(
                "layeradd",
                this.layerAddHandler
            );

            this.map.on(
                "layerremove",
                this.layerRemoveHandler
            );
        }

        /* =================================================
           11. PEMUATAN DATA
           ================================================= */

        async load(forceReload = false) {

            const data = await loadData(forceReload);

            if (this.destroyed) return this;

            this.dataset = data;
            this.features = data.features;

            this.populateFilters();
            this.applyFilters();

            if (
                this.options.fitOnLoad &&
                this.visible
            ) {
                this.fitBounds();
            }

            return this;
        }

        /* =================================================
           12. PEMBUATAN MARKER
           ================================================= */

        rebuildMarkers() {

            this.layer.clearLayers();
            this.markerIndex.clear();

            const allMarkers = [];

            for (const feature of this.filteredFeatures) {

                const p = feature.properties || {};
                const coordinates = getCoordinates(feature);
                const markers = [];

                for (const c of coordinates) {

                    const marker = L.marker(
                        [c[1], c[0]],
                        {
                            icon: createMarkerIcon(
                                p.KLASIFIKAS
                            ),
                            riseOnHover: true,
                            bubblingMouseEvents: false,
                            title: String(
                                p.NAMA_OBJEK || "Objek Toponim"
                            )
                        }
                    );

                    marker.feature = feature;

                    marker.on("click", () => {

                        if (
                            typeof this.options.onSelect ===
                            "function"
                        ) {
                            this.options.onSelect(
                                feature,
                                marker
                            );
                        }
                    });

                    const content = createPopup(feature);

                    marker.bindPopup(content, {
                        minWidth: 220,
                        maxWidth: 285,
                        maxHeight: 340,
                        autoPan: true,
                        autoPanPadding: [20, 20]
                    });

                    const details = content.querySelector(
                        ".bt-popup-details"
                    );

                    details.addEventListener("toggle", () => {
                        if (marker.isPopupOpen()) {
                            marker.getPopup().update();
                        }
                    });

                    markers.push(marker);
                    allMarkers.push(marker);
                }

                this.markerIndex.set(feature, markers);
            }

            if (
                typeof this.layer.addLayers === "function"
            ) {
                this.layer.addLayers(allMarkers);
            } else {
                allMarkers.forEach(marker => {
                    this.layer.addLayer(marker);
                });
            }

            this.updateLabels();
        }

        /* =================================================
           13. LABEL DINAMIS
           ================================================= */

        updateLabels() {

            const showLabel =
                this.map.getZoom() >= this.options.labelZoom;

            this.markerIndex.forEach(
                (markers, feature) => {

                    for (const marker of markers) {

                        if (
                            showLabel &&
                            !marker.getTooltip()
                        ) {
                            marker.bindTooltip(
                                escapeHTML(
                                    feature.properties
                                        ?.NAMA_OBJEK ||
                                    "Toponim"
                                ),
                                {
                                    permanent: false,
                                    direction: "top",
                                    className: "bt-map-tooltip",
                                    opacity: 0.95
                                }
                            );
                        }

                        if (
                            !showLabel &&
                            marker.getTooltip()
                        ) {
                            marker.unbindTooltip();
                        }
                    }
                }
            );
        }

        /* =================================================
           14. VISIBILITAS DAN FILTER
           ================================================= */

        setVisible(visible) {

            this.visible = Boolean(visible);

            if (
                this.visible &&
                !this.map.hasLayer(this.layer)
            ) {
                this.layer.addTo(this.map);
            }

            if (
                !this.visible &&
                this.map.hasLayer(this.layer)
            ) {
                this.map.removeLayer(this.layer);
            }

            this.renderPanel();
            this.notifyChange();

            return this.visible;
        }

        setFilters(criteria = {}) {

            this.criteria = {
                ...this.criteria,
                ...criteria
            };

            return this.applyFilters();
        }

        applyFilters() {

            this.filteredFeatures = filterFeatures(
                this.features,
                this.criteria
            );

            this.rebuildMarkers();
            this.renderPanel();
            this.notifyChange();

            return this.filteredFeatures;
        }

        resetFilters() {

            this.criteria = {
                search: "",
                KLASIFIKAS: "",
                JENIS: "",
                KEGIATAN_O: ""
            };

            return this.applyFilters();
        }

        search(keyword) {
            return this.setFilters({
                search: keyword
            });
        }

        notifyChange() {

            if (
                typeof this.options.onChange === "function"
            ) {
                this.options.onChange(
                    this.getStatistics(),
                    this.filteredFeatures.slice()
                );
            }
        }

        /* =================================================
           15. STATISTIK DINAMIS
           ================================================= */

        getStatistics() {

            const total = this.features.length;
            const selected = this.filteredFeatures.length;
            const categories = countCategories(this.features);

            return {
                total,
                selected,
                visible: this.visible ? selected : 0,
                invalid: this.dataset?.invalid || 0,
                categoryCount: categories.length,
                categories,

                filteredCategories: countCategories(
                    this.filteredFeatures
                ),

                percentage:
                    total > 0 ? selected / total * 100 : 0,

                clustered: this.clusterEnabled
            };
        }

        getUniqueValues(field) {
            return getUniqueValues(this.features, field);
        }

        getFeatures(filtered = false) {

            return (
                filtered
                    ? this.filteredFeatures
                    : this.features
            ).slice();
        }

        /* =================================================
           16. ZOOM DAN FOKUS OBJEK
           ================================================= */

        fitBounds() {

            const coordinates =
                this.filteredFeatures.flatMap(getCoordinates);

            if (!coordinates.length) return false;

            const bounds = L.latLngBounds(
                coordinates.map(c => [c[1], c[0]])
            );

            if (!bounds.isValid()) return false;

            this.map.fitBounds(bounds, {
                padding: [40, 40],
                maxZoom: this.options.maxFitZoom
            });

            return true;
        }

        focusFeature(feature) {

            const markers = this.markerIndex.get(feature);

            if (!markers || !markers.length) {
                return false;
            }

            this.setVisible(true);

            const marker = markers[0];

            const openInformation = () => {

                if (
                    this.destroyed ||
                    !this.visible ||
                    !this.layer.hasLayer(marker)
                ) {
                    return;
                }

                if (
                    typeof this.options.onSelect === "function"
                ) {
                    this.options.onSelect(feature, marker);
                }

                marker.openPopup();
            };

            if (this.clusterEnabled) {

                this.layer.zoomToShowLayer(
                    marker,
                    openInformation
                );

            } else {

                const zoom = Math.min(
                    this.map.getMaxZoom(),
                    Math.max(this.map.getZoom(), 18)
                );

                this.map.setView(
                    marker.getLatLng(),
                    zoom
                );

                openInformation();
            }

            return true;
        }

        /* =================================================
           17. QUERY SELECT
           ================================================= */

        getSelectedGeoJSON() {

            return {
                type: "FeatureCollection",

                features: JSON.parse(
                    JSON.stringify(this.filteredFeatures)
                )
            };
        }

        /* =================================================
           18. REFERENSI SNAPPING
           ================================================= */

        getSnapPoints(filtered = false) {

            const features = filtered
                ? this.filteredFeatures
                : this.features;

            return features.flatMap(feature => {

                return getCoordinates(feature).map(c => ({
                    lat: c[1],
                    lng: c[0],
                    source: LAYER_NAME,
                    objectId: feature.properties?.OBJECTID,
                    name: feature.properties?.NAMA_OBJEK
                }));
            });
        }

        /* =================================================
           19. PANEL TOPONIM EXPLORER
           ================================================= */

        mountPanel(container) {

            const element =
                typeof container === "string"
                    ? document.querySelector(container)
                    : container;

            if (!element) {
                throw new Error(
                    "Container panel toponim tidak ditemukan."
                );
            }

            if (this.panel) this.panel.remove();

            const panel = document.createElement("section");

            panel.className = "bt-panel";

            panel.innerHTML = `

                <div class="bt-eyebrow">
                    GEOGRAPHIC INFORMATION
                </div>

                <h3>
                    <i class="fa-solid fa-location-dot"></i>
                    Toponim Wanurejo
                </h3>

                <p class="bt-description">
                    Eksplorasi lokasi dan informasi
                    objek geografis Desa Wanurejo.
                </p>

                <label class="bt-toggle">

                    <input
                        type="checkbox"
                        data-bt="visibility"
                    >

                    Tampilkan Toponim Wanurejo

                </label>

                <div class="bt-cluster-guide">

                    <i class="fa-solid fa-layer-group"></i>

                    <span data-bt="cluster-guide">
                        Klik kelompok marker untuk
                        melihat lokasi lebih rinci.
                    </span>

                </div>

                <div class="bt-stat-grid">

                    <div class="bt-stat">

                        <strong data-bt="total">0</strong>

                        <span>Total objek</span>

                    </div>

                    <div class="bt-stat">

                        <strong data-bt="selected">0</strong>

                        <span>Hasil seleksi</span>

                    </div>

                </div>

                <div class="bt-field">

                    <label>Cari nama objek</label>

                    <input
                        type="search"
                        data-bt="search"
                        placeholder="Cari tempat atau fasilitas..."
                        aria-label="Cari nama objek"
                    >

                </div>

                <details open>

                    <summary class="bt-section-title">

                        <i class="fa-solid fa-filter"></i>
                        Filter Atribut

                    </summary>

                    <div class="bt-field">

                        <label>Klasifikasi</label>

                        <select
                            data-bt="KLASIFIKAS"
                            aria-label="Klasifikasi"
                        ></select>

                    </div>

                    <div class="bt-field">

                        <label>Jenis objek</label>

                        <select
                            data-bt="JENIS"
                            aria-label="Jenis objek"
                        ></select>

                    </div>

                    <div class="bt-field">

                        <label>Kegiatan atau fungsi</label>

                        <select
                            data-bt="KEGIATAN_O"
                            aria-label="Kegiatan"
                        ></select>

                    </div>

                </details>

                <div class="bt-buttons">

                    <button
                        type="button"
                        class="bt-button"
                        data-bt="zoom"
                    >
                        <i class="fa-solid fa-expand"></i>
                        Zoom hasil
                    </button>

                    <button
                        type="button"
                        class="bt-button bt-button-secondary"
                        data-bt="reset"
                    >
                        <i class="fa-solid fa-rotate-left"></i>
                        Reset
                    </button>

                </div>

                <details>

                    <summary class="bt-section-title">

                        <i class="fa-solid fa-list"></i>
                        Daftar Objek

                    </summary>

                    <div
                        class="bt-results"
                        data-bt="results"
                    ></div>

                </details>

                <details>

                    <summary class="bt-section-title">

                        <i class="fa-solid fa-map"></i>
                        Legenda Toponim

                    </summary>

                    <div data-bt="legend"></div>

                </details>

                <div
                    class="bt-status"
                    data-bt="status"
                    aria-live="polite"
                ></div>
            `;

            element.appendChild(panel);
            this.panel = panel;

            const find = key =>
                panel.querySelector(
                    '[data-bt="' + key + '"]'
                );

            find("visibility").addEventListener(
                "change",
                event => {
                    this.setVisible(event.target.checked);
                }
            );

            find("search").addEventListener(
                "input",
                event => {
                    this.search(event.target.value);
                }
            );

            FILTER_FIELDS.forEach(field => {

                find(field).addEventListener(
                    "change",
                    event => {

                        this.setFilters({
                            [field]: event.target.value
                        });
                    }
                );
            });

            find("zoom").addEventListener(
                "click",
                () => {
                    this.setVisible(true);
                    this.fitBounds();
                }
            );

            find("reset").addEventListener(
                "click",
                () => this.resetFilters()
            );

            this.populateFilters();
            this.renderPanel();

            return panel;
        }

        /* =================================================
           20. DROPDOWN ATRIBUT
           ================================================= */

        populateFilters() {

            if (!this.panel) return;

            const placeholders = {
                KLASIFIKAS: "Semua klasifikasi",
                JENIS: "Semua jenis objek",
                KEGIATAN_O: "Semua kegiatan"
            };

            for (const field of FILTER_FIELDS) {

                const select = this.panel.querySelector(
                    '[data-bt="' + field + '"]'
                );

                select.replaceChildren();

                select.add(
                    new Option(placeholders[field], "")
                );

                for (const value of this.getUniqueValues(field)) {

                    const label =
                        field === "KLASIFIKAS"
                            ? categoryLabel(value)
                            : value;

                    select.add(
                        new Option(label, value)
                    );
                }

                select.value = this.criteria[field] || "";
            }
        }

        /* =================================================
           21. STATISTIK, LEGENDA DAN DAFTAR HASIL
           ================================================= */

        renderPanel() {

            if (!this.panel) return;

            const find = key =>
                this.panel.querySelector(
                    '[data-bt="' + key + '"]'
                );

            const stats = this.getStatistics();

            find("visibility").checked = this.visible;

            if (
                find("search").value !== this.criteria.search
            ) {
                find("search").value = this.criteria.search;
            }

            for (const field of FILTER_FIELDS) {
                find(field).value = this.criteria[field] || "";
            }

            find("total").textContent =
                stats.total.toLocaleString("id-ID");

            find("selected").textContent =
                stats.selected.toLocaleString("id-ID");

            find("zoom").disabled = stats.selected === 0;

            find("cluster-guide").textContent =
                this.clusterEnabled
                    ? "Klik kelompok marker untuk melihat lokasi lebih rinci."
                    : "Clustering tidak tersedia. Marker individual digunakan.";

            const filteredCounts = new Map(
                stats.filteredCategories.map(
                    item => [item.category, item.count]
                )
            );

            find("legend").innerHTML =
                stats.categories.map(item => {

                    const selectedCount =
                        filteredCounts.get(item.category) || 0;

                    return `

                        <div class="bt-legend-row">

                            <span
                                class="bt-legend-symbol"
                                style="background:${item.color}"
                            >
                                <i class="fa-solid ${item.icon}"></i>
                            </span>

                            <span class="bt-legend-name">
                                ${escapeHTML(item.label)}
                            </span>

                            <span class="bt-legend-count">
                                ${selectedCount}/${item.count}
                            </span>

                        </div>
                    `;
                }).join("");

            const resultContainer = find("results");

            resultContainer.replaceChildren();

            if (!this.filteredFeatures.length) {

                const empty = document.createElement("p");

                empty.className = "bt-description";

                empty.textContent = this.dataset
                    ? "Tidak ada objek yang sesuai."
                    : "Dataset belum dimuat.";

                resultContainer.appendChild(empty);

            } else {

                const sorted = this.filteredFeatures
                    .slice()
                    .sort((a, b) =>
                        String(
                            a.properties?.NAMA_OBJEK || ""
                        ).localeCompare(
                            String(
                                b.properties?.NAMA_OBJEK || ""
                            ),
                            "id"
                        )
                    );

                for (const feature of sorted) {

                    const p = feature.properties || {};
                    const symbol = getSymbol(p.KLASIFIKAS);

                    const button =
                        document.createElement("button");

                    button.type = "button";
                    button.className = "bt-result";

                    button.innerHTML = `

                        <span
                            class="bt-legend-symbol"
                            style="background:${symbol.color}"
                        >
                            <i class="fa-solid ${symbol.icon}"></i>
                        </span>

                        <span class="bt-result-text">

                            <strong>
                                ${escapeHTML(
                                    p.NAMA_OBJEK ||
                                    "Objek Toponim"
                                )}
                            </strong>

                            <small>
                                ${escapeHTML(
                                    displayValue(p.KEGIATAN_O)
                                )}
                            </small>

                        </span>

                        <i class="fa-solid fa-chevron-right"></i>
                    `;

                    button.addEventListener(
                        "click",
                        () => this.focusFeature(feature)
                    );

                    resultContainer.appendChild(button);
                }
            }

            const status = find("status");

            if (!this.dataset) {

                status.textContent =
                    "Memuat dataset toponim...";

            } else if (!this.visible) {

                status.textContent =
                    "Layer nonaktif. " +
                    stats.selected +
                    " objek memenuhi filter.";

            } else {

                status.textContent =
                    stats.selected +
                    " dari " +
                    stats.total +
                    " objek memenuhi filter (" +
                    stats.percentage.toLocaleString(
                        "id-ID",
                        {
                            maximumFractionDigits: 1
                        }
                    ) +
                    "%).";

                if (this.clusterEnabled) {
                    status.textContent +=
                        " Clustering aktif.";
                }
            }

            if (stats.invalid > 0) {

                status.textContent +=
                    " " +
                    stats.invalid +
                    " fitur memiliki geometri tidak valid.";
            }
        }

        /* =================================================
           22. PEMBERSIHAN LAYER
           ================================================= */

        destroy() {

            this.destroyed = true;

            this.map.off("zoomend", this.zoomHandler);

            this.map.off(
                "layeradd",
                this.layerAddHandler
            );

            this.map.off(
                "layerremove",
                this.layerRemoveHandler
            );

            if (this.map.hasLayer(this.layer)) {
                this.map.removeLayer(this.layer);
            }

            this.layer.clearLayers();
            this.markerIndex.clear();

            if (this.panel) {
                this.panel.remove();
                this.panel = null;
            }
        }
    }

    /* ====================================================
       23. INISIALISASI MODUL
       ==================================================== */

    async function create(map, options = {}) {

        await loadClusterLibrary();

        const instance = new ToponimLayer(
            map,
            options
        );

        try {

            if (options.container) {
                instance.mountPanel(options.container);
            }

            await instance.load();

            console.info(
                "[BHUMIWANU] Toponim Engine V2.0 aktif:",
                instance.getStatistics()
            );

            return instance;

        } catch (error) {

            instance.destroy();

            console.error(
                "[BHUMIWANU] Kesalahan Toponim:",
                error
            );

            throw error;
        }
    }

    /* ====================================================
       24. PUBLIC API
       Kompatibel dengan Olah Spasial sebelumnya.
       ==================================================== */

    global.BhumiToponim = Object.freeze({

        version: "2.0.0",

        name: LAYER_NAME,

        dataUrl: DATA_URL,

        create,

        loadData,

        getCoordinates,

        getUniqueValues,

        filterFeatures,

        countCategories,

        getSymbol,

        categoryLabel,

        ToponimLayer
    });

    console.info(
        "[BHUMIWANU] Toponim Engine V2.0 siap digunakan."
    );

})(window);