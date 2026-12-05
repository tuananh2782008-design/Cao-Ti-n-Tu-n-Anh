import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { FoodSessionPage } from './pages/FoodSessionPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import {
  AboutPage,
  PrivacyPage,
  StoriesPage,
  TrustPage,
} from './pages/PublicRouteSkeletons';
import { ResultsPage } from './pages/ResultsPage';
import { SurprisePage } from './pages/SurprisePage';
import { VendorProfilePage } from './pages/VendorProfilePage';
import { InternalPreviewProvider } from './lib/internal-preview-context';

const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const TypographySpecimenPage = lazy(() =>
  import('./pages/TypographySpecimenPage').then((m) => ({ default: m.TypographySpecimenPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-[50vh] flex items-center justify-center px-6 py-16 text-[#C8BBA8] text-[14px]"
    >
      Đang tải không gian trải nghiệm Góc Ăn Ngon…
    </div>
  );
}

export default function App() {
  return (
    <InternalPreviewProvider>
      <BrowserRouter>
        <Layout>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/food-session" element={<FoodSessionPage />} />
              <Route path="/results" element={<ResultsPage />} />
              <Route path="/surprise" element={<SurprisePage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/vendors/:slug" element={<VendorProfilePage />} />
              <Route path="/stories" element={<StoriesPage />} />
              <Route path="/trust" element={<TrustPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/typography-specimen" element={<TypographySpecimenPage />} />
              <Route path="/admin/*" element={<AdminDashboardPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </Layout>
      </BrowserRouter>
    </InternalPreviewProvider>
  );
}
