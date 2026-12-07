import type { ReactNode } from "react";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import { Box, Button, Card, Link, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink, useNavigate } from "react-router";

import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { CONTACT_EMAIL } from "@/config";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack component="section" spacing={1}>
      <Typography variant="h3" component="h2">
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

function Paragraph({ children }: { children: ReactNode }) {
  return <Typography sx={{ color: "text.secondary", lineHeight: 1.6 }}>{children}</Typography>;
}

function Bullets({ items }: { items: string[] }) {
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.5, color: "text.secondary", lineHeight: 1.6 }}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </Box>
  );
}

/** What the app keeps about you and why, and whose work it builds on. Public. */
export function PrivacyPage() {
  const { t } = useTranslation("privacy");
  const navigate = useNavigate();
  // came from inside the app: back; opened directly: to the start
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate("/"));

  return (
    <Box sx={{ minHeight: "100dvh", bgcolor: "background.default", px: 2, py: { xs: 3, md: 5 } }}>
      <Stack spacing={3} sx={{ maxWidth: 720, mx: "auto" }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <RouterLink to="/" aria-label="Loxofit" style={{ textDecoration: "none" }}>
            <Logo size={32} />
          </RouterLink>
          <LanguageSwitcher />
        </Stack>
        <Button
          startIcon={<ArrowBackRounded />}
          onClick={back}
          sx={{ alignSelf: "flex-start", ml: -1 }}
        >
          {t("back")}
        </Button>

        <Stack spacing={0.5}>
          <Typography variant="h1" sx={{ fontSize: { xs: 28, md: 34 } }}>
            {t("title")}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {t("updated")}
          </Typography>
        </Stack>

        <Card sx={{ p: { xs: 2.5, md: 4 } }}>
          <Stack spacing={3.5}>
            <Section title={t("who.title")}>
              <Paragraph>{t("who.body")}</Paragraph>
            </Section>
            <Section title={t("data.title")}>
              <Bullets
                items={[
                  t("data.account"),
                  t("data.profile"),
                  t("data.training"),
                  t("data.estimates"),
                ]}
              />
            </Section>
            <Section title={t("purpose.title")}>
              <Paragraph>{t("purpose.body")}</Paragraph>
            </Section>
            <Section title={t("browser.title")}>
              <Bullets
                items={[t("browser.cookie"), t("browser.language"), t("browser.nothingElse")]}
              />
            </Section>
            <Section title={t("retention.title")}>
              <Paragraph>{t("retention.body")}</Paragraph>
            </Section>
            <Section title={t("rights.title")}>
              <Paragraph>{t("rights.body")}</Paragraph>
              {CONTACT_EMAIL && (
                <Paragraph>
                  {t("rights.contact")}{" "}
                  <Link href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</Link>
                </Paragraph>
              )}
            </Section>
            <Section title={t("credits.title")}>
              <Paragraph>
                {t("credits.icon")}{" "}
                <Link href="https://icons8.com" target="_blank" rel="noopener noreferrer">
                  Icons8
                </Link>
              </Paragraph>
              <Paragraph>{t("credits.fonts")}</Paragraph>
              <Paragraph>{t("credits.software")}</Paragraph>
            </Section>
          </Stack>
        </Card>
      </Stack>
    </Box>
  );
}
