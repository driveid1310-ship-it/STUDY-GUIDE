import { CinematicIntro } from './components/CinematicIntro';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './lib/auth';
import { RouterProvider, useRouter } from './lib/router';
import { AboutPage } from './pages/AboutPage';
import { AppWorkspacePage } from './pages/AppWorkspacePage';
import { ContactPage } from './pages/ContactPage';
import { FeaturesPage } from './pages/FeaturesPage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ProductPage } from './pages/ProductPage';
import { SettingsPage } from './pages/SettingsPage';
import { TechnologyPage } from './pages/TechnologyPage';

function AppRoutes() {
  const { path } = useRouter();

  let page;
  switch (path) {
    case '/':
      page = <HomePage />;
      break;
    case '/product':
      page = <ProductPage />;
      break;
    case '/features':
      page = <FeaturesPage />;
      break;
    case '/technology':
      page = <TechnologyPage />;
      break;
    case '/privacy':
      page = <PrivacyPage />;
      break;
    case '/about':
      page = <AboutPage />;
      break;
    case '/contact':
      page = <ContactPage />;
      break;
    case '/app':
      page = <AppWorkspacePage />;
      break;
    case '/settings':
      page = <SettingsPage />;
      break;
    default:
      page = <NotFoundPage />;
  }

  return (
    <div className="page-shell">
      <CinematicIntro />
      <Navbar />
      <main id="main-content">{page}</main>
      <Footer />
    </div>
  );
}

export function App() {
  return (
    <AuthProvider>
      <RouterProvider>
        <AppRoutes />
      </RouterProvider>
    </AuthProvider>
  );
}
