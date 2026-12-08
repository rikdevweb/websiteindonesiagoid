/** Logika antarmuka direktori. File frontend yang dikirim ke browser tidak dapat dirahasiakan. */
        /**
         * Dataset Lengkap 38 Provinsi, 98 Kota, 416 Kabupaten,
         * serta Perguruan Tinggi Negeri (PTN/PTKIN/Politeknik/Kedinasan) dan Swasta (PTS) di Indonesia.
         * Format domain murni (.go.id / .ac.id / .edu / .id).
         * Copyright by Erik Cyber Security Independent.
         */
        

        /**
         * Validasi dataset sebelum dipakai untuk membentuk HTML dan URL.
         * Dataset ini bersifat statis, tetapi validasi mencegah data yang keliru/tersisipi
         * markup atau skema URL berbahaya ikut dirender saat file diperbarui.
         */
        function validateDirectoryData(data) {
            const domainPattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
            const requiredLists = ["kota", "kabupaten", "ptn", "pts"];
            if (!Array.isArray(data) || data.length === 0) {
                throw new Error("Dataset direktori tidak valid.");
            }
            for (const item of data) {
                if (!item || typeof item.provinsi !== "string" || typeof item.wilayah !== "string") {
                    throw new Error("Identitas provinsi pada dataset tidak valid.");
                }
                if (typeof item.domain !== "string" || !domainPattern.test(item.domain)) {
                    throw new Error("Domain provinsi tidak valid pada dataset.");
                }
                for (const key of requiredLists) {
                    if (!Array.isArray(item[key]) || item[key].some(domain =>
                        typeof domain !== "string" || !domainPattern.test(domain)
                    )) {
                        throw new Error(`Daftar domain ${key} tidak valid pada dataset.`);
                    }
                }
            }
        }

        validateDirectoryData(DATA_PEMDA);

        // Deduplikasi otomatis setiap kategori domain saat inisialisasi agar hitungan selalu bersih dan unik
        DATA_PEMDA.forEach(item => {
            item.kota = [...new Set(item.kota)];
            item.kabupaten = [...new Set(item.kabupaten)];
            item.ptn = [...new Set(item.ptn)];
            item.pts = [...new Set(item.pts)];
        });

        // Daftar Wilayah Kepulauan untuk Filter
        const REGIONS = [
            "Semua",
            "Sumatra",
            "Jawa",
            "Bali & Nusra",
            "Kalimantan",
            "Sulawesi",
            "Maluku",
            "Papua"
        ];

        // State Aplikasi
        const state = {
            search: "",
            region: "Semua",
            typeFilter: "all",
            cols: 2
        };

        let lastFilteredData = [];
        let toastTimeout = null;

        // Referensi Elemen DOM
        const regionFilters = document.getElementById("regionFilters");
        const provinceGrid = document.getElementById("provinceGrid");
        const emptyState = document.getElementById("emptyState");
        const searchInput = document.getElementById("searchInput");
        const btnClearSearch = document.getElementById("btnClearSearch");
        const statProvinsi = document.getElementById("statProvinsi");
        const statKota = document.getElementById("statKota");
        const statKab = document.getElementById("statKab");
        const statPtn = document.getElementById("statPtn");
        const statPts = document.getElementById("statPts");
        const statTotal = document.getElementById("statTotal");
        const toast = document.getElementById("toast");
        const toastMessage = document.getElementById("toastMessage");
        const btnBackToTop = document.getElementById("btnBackToTop");

        /**
         * Mengamankan karakter HTML agar tidak memicu XSS saat dirender.
         */
        function escapeHtml(str) {
            return String(str)
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;")
                .replace(/'/g, "&#39;");
        }

        /**
         * Mengamankan karakter khusus RegExp pada kata kunci pencarian.
         */
        function escapeRegExp(str) {
            return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        }

        /**
         * Menyorot kata kunci pencarian yang cocok di dalam teks.
         */
        function highlightText(text, query) {
            const safeText = escapeHtml(text);
            if (!query) return safeText;
            const regex = new RegExp(`(${escapeRegExp(escapeHtml(query))})`, "gi");
            return safeText.replace(
                regex,
                '<mark class="bg-cyan-400/30 dark:bg-cyan-500/30 text-inherit px-0.5 rounded">$1</mark>'
            );
        }

        /**
         * Menampilkan notifikasi toast sementara di kanan bawah.
         */
        function showToast(message) {
            if (!toast || !toastMessage) return;
            toastMessage.textContent = message;
            toast.classList.remove("translate-y-20", "opacity-0", "pointer-events-none");
            clearTimeout(toastTimeout);
            toastTimeout = setTimeout(() => {
                toast.classList.add("translate-y-20", "opacity-0", "pointer-events-none");
            }, 2600);
        }

        /**
         * Menyalin teks ke clipboard menggunakan execCommand agar kompatibel di dalam iframe.
         */
        function copyToClipboard(text, message = "Berhasil disalin!") {
            try {
                const textarea = document.createElement("textarea");
                textarea.value = text;
                textarea.setAttribute("readonly", "");
                textarea.style.position = "fixed";
                textarea.style.opacity = "0";
                textarea.style.left = "-9999px";
                document.body.appendChild(textarea);
                textarea.select();
                textarea.setSelectionRange(0, textarea.value.length);
                const copied = document.execCommand("copy");
                document.body.removeChild(textarea);

                if (copied) {
                    showToast(message);
                    return;
                }

                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(text)
                        .then(() => showToast(message))
                        .catch(() => showToast("Gagal menyalin ke clipboard."));
                } else {
                    showToast("Gagal menyalin ke clipboard.");
                }
            } catch (err) {
                console.error("Clipboard error:", err);
                showToast("Gagal menyalin ke clipboard.");
            }
        }

        /**
         * Menyaring dataset berdasarkan wilayah, kategori aktif, dan kata kunci pencarian.
         */
        function getFilteredData() {
            const q = state.search.trim().toLowerCase();
            const f = state.typeFilter;

            const includeProvDomain = f === "all" || f === "pemda";
            const includeKota = f === "all" || f === "pemda" || f === "kota";
            const includeKab = f === "all" || f === "pemda" || f === "kab";
            const includePtn = f === "all" || f === "kampus" || f === "ptn";
            const includePts = f === "all" || f === "kampus" || f === "pts";

            return DATA_PEMDA
                .filter(item => state.region === "Semua" || item.wilayah === state.region)
                .map(item => {
                    const baseKota = includeKota ? item.kota : [];
                    const baseKab = includeKab ? item.kabupaten : [];
                    const basePtn = includePtn ? item.ptn : [];
                    const basePts = includePts ? item.pts : [];

                    if (!q) {
                        return {
                            ...item,
                            kota: baseKota,
                            kabupaten: baseKab,
                            ptn: basePtn,
                            pts: basePts
                        };
                    }

                    const provNameMatch =
                        item.provinsi.toLowerCase().includes(q) ||
                        item.wilayah.toLowerCase().includes(q);
                    const provDomainMatch =
                        includeProvDomain && item.domain.toLowerCase().includes(q);

                    if (provNameMatch || provDomainMatch) {
                        return {
                            ...item,
                            kota: baseKota,
                            kabupaten: baseKab,
                            ptn: basePtn,
                            pts: basePts
                        };
                    }

                    return {
                        ...item,
                        kota: baseKota.filter(d => d.toLowerCase().includes(q)),
                        kabupaten: baseKab.filter(d => d.toLowerCase().includes(q)),
                        ptn: basePtn.filter(d => d.toLowerCase().includes(q)),
                        pts: basePts.filter(d => d.toLowerCase().includes(q))
                    };
                })
                .filter(item => {
                    const hasAnyList =
                        item.kota.length > 0 ||
                        item.kabupaten.length > 0 ||
                        item.ptn.length > 0 ||
                        item.pts.length > 0;

                    if (q) {
                        const provMatch =
                            item.provinsi.toLowerCase().includes(q) ||
                            item.wilayah.toLowerCase().includes(q) ||
                            (includeProvDomain && item.domain.toLowerCase().includes(q));
                        return provMatch ? (includeProvDomain || hasAnyList) : hasAnyList;
                    }

                    return includeProvDomain ? true : hasAnyList;
                });
        }

        /**
         * Membuat satu baris item domain lengkap dengan tombol salin dan buka tautan.
         */
        function createDomainRow(domain, query, dotClass) {
            const safeDomain = escapeHtml(domain);
            return `
                <li class="group/item flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white dark:hover:bg-slate-900/90 transition">
                    <button
                        type="button"
                        data-copy="${safeDomain}"
                        title="Klik untuk menyalin ${safeDomain}"
                        class="flex items-center gap-2.5 min-w-0 flex-1 text-left font-mono text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 group-hover/item:text-cyan-700 dark:group-hover/item:text-cyan-300 transition"
                    >
                        <span class="w-1.5 h-1.5 rounded-full ${dotClass} shrink-0"></span>
                        <span class="truncate">${highlightText(domain, query)}</span>
                    </button>
                    <div class="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            data-copy="${safeDomain}"
                            aria-label="Salin ${safeDomain}"
                            title="Salin domain"
                            class="p-1.5 rounded-lg text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-400 hover:bg-cyan-500/10 transition"
                        >
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                        </button>
                        <a
                            href="https://${safeDomain}"
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Buka ${safeDomain}"
                            title="Buka situs https://${safeDomain}"
                            class="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-500/10 transition"
                        >
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                            </svg>
                        </a>
                    </div>
                </li>
            `;
        }

        /**
         * Membuat bagian daftar kategori (Kota, Kabupaten, PTN, atau PTS) di dalam kartu provinsi.
         */
        function createCategorySection({ title, list, emptyMsg, idx, catKey, dotClass, titleClass, badgeClass, query }) {
            return `
                <div class="space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                            <span class="w-2 h-2 rounded-full ${dotClass} shrink-0"></span>
                            <h3 class="text-xs font-extrabold uppercase tracking-wider ${titleClass} truncate">${escapeHtml(title)}</h3>
                            <span class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold ${badgeClass} shrink-0">
                                ${list.length}
                            </span>
                        </div>
                        ${list.length > 0 ? `
                            <button
                                type="button"
                                data-copy-cat="${idx}:${catKey}"
                                title="Salin semua domain di ${escapeHtml(title)}"
                                class="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:text-cyan-600 dark:hover:text-cyan-300 bg-slate-100 dark:bg-slate-800/80 hover:bg-cyan-500/10 border border-slate-200 dark:border-slate-700/80 transition shrink-0"
                            >
                                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                                Salin
                            </button>
                        ` : ""}
                    </div>
                    ${list.length > 0 ? `
                        <ul class="max-h-72 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/70 rounded-2xl bg-slate-100/70 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800/90 p-1">
                            ${list.map(d => createDomainRow(d, query, dotClass)).join("")}
                        </ul>
                    ` : `
                        <p class="text-xs italic text-slate-400 dark:text-slate-500 px-3 py-2.5 rounded-2xl bg-slate-100/60 dark:bg-slate-950/40 border border-dashed border-slate-300/80 dark:border-slate-800">
                            ${emptyMsg}
                        </p>
                    `}
                </div>
            `;
        }

        /**
         * Merender chip filter wilayah pulau.
         */
        function renderRegionChips() {
            regionFilters.innerHTML = REGIONS.map(region => {
                const isActive = state.region === region;
                const count = region === "Semua"
                    ? DATA_PEMDA.length
                    : DATA_PEMDA.filter(d => d.wilayah === region).length;

                return `
                    <button
                        type="button"
                        data-region="${region}"
                        class="px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                            isActive
                                ? "bg-gradient-to-r from-cyan-600 to-indigo-600 text-white border-cyan-500/50 shadow-sm shadow-cyan-500/20"
                                : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-cyan-500/40 hover:text-cyan-600 dark:hover:text-cyan-300"
                        }"
                    >
                        ${region} <span class="opacity-75 ml-0.5 font-mono">(${count})</span>
                    </button>
                `;
            }).join("");
        }

        /**
         * Merender seluruh kartu provinsi berdasarkan state saat ini.
         */
        function renderGrid() {
            const filtered = getFilteredData();
            lastFilteredData = filtered;
            const q = state.search.trim();
            const f = state.typeFilter;

            const showProvDomain = f === "all" || f === "pemda";
            const showKotaSection = f === "all" || f === "pemda" || f === "kota";
            const showKabSection = f === "all" || f === "pemda" || f === "kab";
            const showPtnSection = f === "all" || f === "kampus" || f === "ptn";
            const showPtsSection = f === "all" || f === "kampus" || f === "pts";

            // Perbarui jumlah kolom pada breakpoint desktop
            provinceGrid.classList.remove("md:grid-cols-2", "lg:grid-cols-3");
            if (state.cols === 3) {
                provinceGrid.classList.add("md:grid-cols-2", "lg:grid-cols-3");
            } else {
                provinceGrid.classList.add("md:grid-cols-2");
            }

            // Hitung statistik aktif
            let totalKota = 0;
            let totalKab = 0;
            let totalPtn = 0;
            let totalPts = 0;
            filtered.forEach(item => {
                totalKota += item.kota.length;
                totalKab += item.kabupaten.length;
                totalPtn += item.ptn.length;
                totalPts += item.pts.length;
            });

            const totalProvDomains = showProvDomain ? filtered.length : 0;

            statProvinsi.textContent = filtered.length;
            statKota.textContent = totalKota;
            statKab.textContent = totalKab;
            statPtn.textContent = totalPtn;
            statPts.textContent = totalPts;
            statTotal.textContent = totalProvDomains + totalKota + totalKab + totalPtn + totalPts;

            if (filtered.length === 0) {
                provinceGrid.innerHTML = "";
                emptyState.classList.remove("hidden");
                return;
            }

            emptyState.classList.add("hidden");

            provinceGrid.innerHTML = filtered.map((item, idx) => {
                const summaryParts = [];
                if (showKotaSection) summaryParts.push(`${item.kota.length} Kota`);
                if (showKabSection) summaryParts.push(`${item.kabupaten.length} Kab`);
                if (showPtnSection) summaryParts.push(`${item.ptn.length} PTN`);
                if (showPtsSection) summaryParts.push(`${item.pts.length} PTS`);

                return `
                    <article class="group/card bg-white/95 dark:bg-slate-900/85 backdrop-blur-md rounded-3xl border border-slate-200/90 dark:border-slate-800/90 hover:border-cyan-500/50 dark:hover:border-cyan-400/40 shadow-sm hover:shadow-xl hover:shadow-cyan-500/10 transition-all duration-300 overflow-hidden flex flex-col">
                        <!-- Garis Aksen Neon Atas -->
                        <div class="h-1 w-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-emerald-500"></div>

                        <!-- Header Kartu Provinsi -->
                        <div class="p-4 sm:p-5 bg-gradient-to-br from-slate-900 via-[#0d1633] to-indigo-950 text-white relative overflow-hidden">
                            <div aria-hidden="true" class="absolute right-0 top-0 w-32 h-32 bg-cyan-500/10 rounded-full blur-2xl pointer-events-none"></div>
                            <div class="relative flex items-start justify-between gap-3">
                                <div class="min-w-0">
                                    <div class="flex flex-wrap items-center gap-2 mb-1.5">
                                        <span class="px-2.5 py-0.5 rounded-lg bg-cyan-500/20 text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-200 border border-cyan-400/30">
                                            ${escapeHtml(item.wilayah)}
                                        </span>
                                        <span class="text-[11px] text-slate-300 font-medium font-mono">
                                            ${summaryParts.join(" &bull; ")}
                                        </span>
                                    </div>
                                    <h2 class="text-base sm:text-lg font-black tracking-tight leading-snug text-white">
                                        PROVINSI ${highlightText(item.provinsi, q)}
                                    </h2>
                                </div>

                                <button
                                    type="button"
                                    data-copy-prov="${idx}"
                                    title="Salin semua domain terfilter di Provinsi ${escapeHtml(item.provinsi)}"
                                    class="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/30 text-xs font-bold text-cyan-100 border border-cyan-400/30 transition"
                                >
                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                    </svg>
                                    Salin Semua
                                </button>
                            </div>

                            ${showProvDomain ? `
                                <!-- Domain Portal Provinsi -->
                                <div class="relative mt-3.5 pt-3 border-t border-white/10 flex items-center justify-between gap-2">
                                    <button
                                        type="button"
                                        data-copy="${escapeHtml(item.domain)}"
                                        class="inline-flex items-center gap-2 font-mono text-xs sm:text-sm font-semibold text-cyan-200 hover:text-white transition truncate"
                                        title="Klik untuk menyalin domain provinsi"
                                    >
                                        <span class="px-1.5 py-0.5 rounded-md bg-indigo-500/40 text-[10px] font-sans font-bold uppercase tracking-wider text-indigo-100 border border-indigo-400/30">PROV</span>
                                        <span class="truncate">${highlightText(item.domain, q)}</span>
                                    </button>
                                    <a
                                        href="https://${escapeHtml(item.domain)}"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="text-cyan-200 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition shrink-0"
                                        title="Buka portal provinsi"
                                    >
                                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                        </svg>
                                    </a>
                                </div>
                            ` : ""}
                        </div>

                        <!-- Isi Kartu: LIST KOTA, LIST KABUPATEN, LIST PTN & LIST PTS -->
                        <div class="p-4 sm:p-5 space-y-5 flex-1">
                            ${showKotaSection ? createCategorySection({
                                title: "LIST KOTA",
                                list: item.kota,
                                emptyMsg: "Tidak memiliki wilayah kota otonom.",
                                idx,
                                catKey: "kota",
                                dotClass: "bg-sky-500",
                                titleClass: "text-sky-700 dark:text-sky-400",
                                badgeClass: "bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/80",
                                query: q
                            }) : ""}

                            ${showKabSection ? createCategorySection({
                                title: "LIST KABUPATEN",
                                list: item.kabupaten,
                                emptyMsg: "Tidak ada data kabupaten yang cocok.",
                                idx,
                                catKey: "kabupaten",
                                dotClass: "bg-emerald-500",
                                titleClass: "text-emerald-700 dark:text-emerald-400",
                                badgeClass: "bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80",
                                query: q
                            }) : ""}

                            ${showPtnSection ? createCategorySection({
                                title: "LIST KAMPUS NEGERI (PTN)",
                                list: item.ptn,
                                emptyMsg: "Belum terdapat PTN induk terdaftar di provinsi ini.",
                                idx,
                                catKey: "ptn",
                                dotClass: "bg-amber-500",
                                titleClass: "text-amber-700 dark:text-amber-400",
                                badgeClass: "bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80",
                                query: q
                            }) : ""}

                            ${showPtsSection ? createCategorySection({
                                title: "LIST KAMPUS SWASTA (PTS)",
                                list: item.pts,
                                emptyMsg: "Belum terdapat PTS utama terdaftar di daftar ini.",
                                idx,
                                catKey: "pts",
                                dotClass: "bg-violet-500",
                                titleClass: "text-violet-700 dark:text-violet-400",
                                badgeClass: "bg-violet-50 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800/80",
                                query: q
                            }) : ""}
                        </div>

                        <!-- Footer Copyright pada Setiap Kartu Provinsi -->
                        <div class="px-4 sm:px-5 py-2.5 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            <span class="inline-flex items-center gap-1.5 truncate">
                                <svg class="w-3 h-3 text-cyan-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                </svg>
                                <span class="truncate">&copy; Copyright by <strong class="text-slate-700 dark:text-cyan-300">Erik Cyber Security Independent</strong></span>
                            </span>
                            <span class="shrink-0 text-emerald-600 dark:text-emerald-400 font-bold">VERIFIED</span>
                        </div>
                    </article>
                `;
            }).join("");
        }

        /**
         * Mengumpulkan seluruh domain terfilter dalam format teks polos (1 domain per baris).
         */
        function buildPlainTextList() {
            const filtered = getFilteredData();
            const showProvDomain = state.typeFilter === "all" || state.typeFilter === "pemda";
            const lines = [];
            filtered.forEach(item => {
                if (showProvDomain) lines.push(item.domain);
                item.kota.forEach(d => lines.push(d));
                item.kabupaten.forEach(d => lines.push(d));
                item.ptn.forEach(d => lines.push(d));
                item.pts.forEach(d => lines.push(d));
            });
            return lines;
        }

        /**
         * Inisialisasi tema (default Dark Mode untuk tampilan Cyber Security yang optimal).
         */
        function initTheme() {
            try {
                document.documentElement.classList.add("dark");
            } catch (err) {
                console.error("Theme init error:", err);
            }
        }

        // ================= EVENT LISTENERS =================

        // Toggle Tema Gelap / Terang
        document.getElementById("btnThemeToggle").addEventListener("click", () => {
            document.documentElement.classList.toggle("dark");
        });

        // Pencarian Real-Time
        searchInput.addEventListener("input", (e) => {
            // Batasi panjang input agar pencarian tidak menerima payload berukuran berlebihan.
            state.search = String(e.target.value).slice(0, 100);
            if (searchInput.value !== state.search) searchInput.value = state.search;
            btnClearSearch.classList.toggle("hidden", state.search.length === 0);
            renderGrid();
        });

        // Pintasan Keyboard '/' untuk fokus ke pencarian & 'Escape' untuk keluar
        document.addEventListener("keydown", (e) => {
            if (e.key === "/" && document.activeElement !== searchInput) {
                e.preventDefault();
                searchInput.focus();
            } else if (e.key === "Escape" && document.activeElement === searchInput) {
                searchInput.blur();
            }
        });

        // Hapus Pencarian
        btnClearSearch.addEventListener("click", () => {
            state.search = "";
            searchInput.value = "";
            btnClearSearch.classList.add("hidden");
            searchInput.focus();
            renderGrid();
        });

        // Reset Semua Filter
        document.getElementById("btnResetFilters").addEventListener("click", () => {
            state.search = "";
            state.region = "Semua";
            state.typeFilter = "all";
            searchInput.value = "";
            btnClearSearch.classList.add("hidden");
            updateTypeButtons();
            renderRegionChips();
            renderGrid();
        });

        // Filter Wilayah Pulau (Event Delegation)
        regionFilters.addEventListener("click", (e) => {
            const btn = e.target.closest("button[data-region]");
            if (!btn) return;
            state.region = btn.dataset.region;
            renderRegionChips();
            renderGrid();
        });

        // Filter Jenis (Semua / Pemda / Kota / Kab / Kampus / PTN / PTS)
        function updateTypeButtons() {
            document.querySelectorAll(".type-btn").forEach(btn => {
                const active = btn.dataset.typeFilter === state.typeFilter;
                btn.className = active
                    ? "type-btn px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-indigo-600 text-white shadow-sm transition"
                    : "type-btn px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition";
            });
        }

        document.querySelectorAll(".type-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                state.typeFilter = btn.dataset.typeFilter;
                updateTypeButtons();
                renderGrid();
            });
        });

        // Pengaturan Jumlah Kolom (2 Kolom / 3 Kolom)
        document.querySelectorAll(".col-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                state.cols = Number(btn.dataset.cols);
                document.querySelectorAll(".col-btn").forEach(b => {
                    const active = Number(b.dataset.cols) === state.cols;
                    b.className = active
                        ? "col-btn px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-cyan-600 dark:text-cyan-300 shadow-sm transition"
                        : "col-btn px-3 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition";
                });
                renderGrid();
            });
        });

        // Klik Salin Domain Tunggal, Salin Per Kategori, atau Salin Satu Provinsi
        provinceGrid.addEventListener("click", (e) => {
            const copySingleBtn = e.target.closest("[data-copy]");
            if (copySingleBtn) {
                const domain = copySingleBtn.dataset.copy;
                copyToClipboard(domain, `Disalin: ${domain}`);
                return;
            }

            const copyCatBtn = e.target.closest("[data-copy-cat]");
            if (copyCatBtn) {
                const [idxStr, catKey] = copyCatBtn.dataset.copyCat.split(":");
                const item = lastFilteredData[Number(idxStr)];
                if (item && Array.isArray(item[catKey]) && item[catKey].length > 0) {
                    const list = item[catKey];
                    copyToClipboard(list.join("\n"), `${list.length} domain ${catKey.toUpperCase()} ${item.provinsi} disalin!`);
                }
                return;
            }

            const copyProvBtn = e.target.closest("[data-copy-prov]");
            if (copyProvBtn) {
                const item = lastFilteredData[Number(copyProvBtn.dataset.copyProv)];
                if (item) {
                    const showProvDomain = state.typeFilter === "all" || state.typeFilter === "pemda";
                    const domains = [
                        ...(showProvDomain ? [item.domain] : []),
                        ...item.kota,
                        ...item.kabupaten,
                        ...item.ptn,
                        ...item.pts
                    ];
                    copyToClipboard(domains.join("\n"), `${domains.length} domain Provinsi ${item.provinsi} disalin!`);
                }
            }
        });

        // Tombol Salin Semua Domain Terfilter
        document.getElementById("btnCopyAll").addEventListener("click", () => {
            const lines = buildPlainTextList();
            if (lines.length === 0) {
                showToast("Tidak ada domain untuk disalin.");
                return;
            }
            copyToClipboard(lines.join("\n"), `${lines.length} domain berhasil disalin!`);
        });

        // Tombol Unduh .TXT
        document.getElementById("btnDownloadTxt").addEventListener("click", () => {
            try {
                const lines = buildPlainTextList();
                if (lines.length === 0) {
                    showToast("Tidak ada domain untuk diunduh.");
                    return;
                }
                const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                const regionSuffix = state.region === "Semua" ? "indonesia" : state.region.toLowerCase().replace(/[^a-z0-9]+/g, "_");
                a.download = `daftar_domain_${state.typeFilter}_${regionSuffix}_ecsi.txt`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                showToast(`Mengunduh ${lines.length} domain (.txt)...`);
            } catch (err) {
                console.error("Download error:", err);
                showToast("Gagal mengunduh file.");
            }
        });

        // Tampilkan / Sembunyikan Tombol Kembali ke Atas saat scroll
        window.addEventListener("scroll", () => {
            if (!btnBackToTop) return;
            const show = window.scrollY > 360;
            btnBackToTop.classList.toggle("translate-y-16", !show);
            btnBackToTop.classList.toggle("opacity-0", !show);
            btnBackToTop.classList.toggle("pointer-events-none", !show);
        }, { passive: true });

        btnBackToTop.addEventListener("click", () => {
            window.scrollTo({ top: 0, behavior: "smooth" });
        });

        // Render Awal saat Halaman Dimuat
        window.addEventListener("DOMContentLoaded", () => {
            initTheme();
            renderRegionChips();
            renderGrid();
        });
    