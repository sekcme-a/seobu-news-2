"use client";

import { createBrowserSupabaseClient } from "@/utils/supabase/client";
import { useEffect, useState } from "react";
import {
  Box,
  Switch,
  Typography,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Button,
  TextField,
} from "@mui/material";
import {
  LocalizationProvider,
  DatePicker,
  TimePicker,
} from "@mui/x-date-pickers";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import dayjs from "dayjs";

const AUTHOR_CITIES = [
  { id: "ansan", label: "안산" },
  { id: "taebaek", label: "태백" },
  { id: "incheon", label: "인천" },
  { id: "siheung", label: "시흥" },
  { id: "seobu", label: "서부" },
];

const CITIES = ["ansan", "siheung", "incheon"];

export default function Settings({
  setPage,
  settings,
  setSettings,
  authors,
  setAuthors,
}) {
  const supabase = createBrowserSupabaseClient();

  const [autoEnabled, setAutoEnabled] = useState(false);
  const [scheduleTime, setScheduleTime] = useState(
    dayjs().set("hour", 9).set("minute", 0),
  );

  const [lastCheckedDate] = useState(dayjs().format("YYYY-MM-DD"));

  const [isWorking, setIsWorking] = useState(false);
  const [isMacroRunning, setIsMacroRunning] = useState(false);

  const isInvalidRange = (item) => {
    const s = item?.startDate;
    const e = item?.endDate;
    if (!s?.isValid?.() || !e?.isValid?.()) return false;
    return s.startOf("day").isAfter(e.startOf("day"));
  };

  const hasInvalidDate = Object.values(settings || {}).some(
    (s) => s?.enabled && isInvalidRange(s),
  );

  useEffect(() => {
    const fetchData = async () => {
      const { data, error } = await supabase
        .from("routine2")
        .select("type, date")
        .in("type", CITIES);

      const { data: enabledRow } = await supabase
        .from("routine2")
        .select("data")
        .eq("type", "city_enabled")
        .single();

      if (error) {
        console.error("데이터 로딩 실패:", error);
      } else {
        const today = dayjs().startOf("day");
        const savedEnabled = enabledRow?.data || {};

        setSettings((prev) => {
          const updatedSettings = { ...(prev || {}) };

          data?.forEach((row) => {
            if (updatedSettings[row.type]) {
              const lastDate = dayjs(row.date).startOf("day");
              const nextDay = lastDate.add(1, "day");
              const hasSavedBool = typeof savedEnabled[row.type] === "boolean";
              const fallbackEnabled =
                updatedSettings[row.type].enabled ?? !nextDay.isAfter(today);

              updatedSettings[row.type] = {
                ...updatedSettings[row.type],
                startDate: nextDay,
                endDate: today,
                enabled: hasSavedBool ? savedEnabled[row.type] : fallbackEnabled,
              };
            }
          });

          CITIES.forEach((key) => {
            if (
              updatedSettings[key] &&
              typeof savedEnabled[key] === "boolean"
            ) {
              updatedSettings[key] = {
                ...updatedSettings[key],
                enabled: savedEnabled[key],
              };
            }
          });

          return updatedSettings;
        });
      }

      const { data: authorData } = await supabase
        .from("routine2")
        .select("data")
        .eq("type", "authors")
        .single();

      if (authorData && authorData.data) {
        const rawAuthors = authorData.data;
        setAuthors((prev) => {
          const keys = new Set([
            ...AUTHOR_CITIES.map((c) => c.id),
            ...Object.keys(prev || {}),
            ...Object.keys(rawAuthors || {}),
          ]);
          const formattedForInput = {};

          keys.forEach((key) => {
            const val = rawAuthors[key];
            formattedForInput[key] = Array.isArray(val)
              ? val.join(", ")
              : val || "";
          });
          return formattedForInput;
        });
      }

      const { data: scheduleData } = await supabase
        .from("routine2")
        .select("date")
        .eq("type", "schedule_time")
        .single();

      if (scheduleData && scheduleData.date) {
        setScheduleTime(dayjs(scheduleData.date));
        setAutoEnabled(true);
      }
    };

    const fetchIsWorking = async () => {
      const { data } = await supabase
        .from("routine2")
        .select("date")
        .eq("type", "check_button")
        .single();

      if (data && data.date) {
        const lastCheck = dayjs(data.date);
        const now = dayjs();
        if (now.diff(lastCheck, "minute") <= 10) {
          setIsWorking(true);
        } else {
          setIsWorking(false);
        }
      }
    };

    fetchData();
    fetchIsWorking();
  }, []);

  const handleToggle = (city) => {
    const item = settings?.[city];
    if (!item) return;

    if (!item.enabled && isInvalidRange(item)) {
      alert("시작 날짜가 종료 날짜보다 늦을 수 없습니다.");
      return;
    }
    setSettings((prev) => ({
      ...prev,
      [city]: { ...prev[city], enabled: !prev[city].enabled },
    }));
  };

  const handleDateChange = (city, field, value) => {
    setSettings((prev) => {
      const updatedCity = { ...prev[city], [field]: value };
      if (isInvalidRange(updatedCity)) {
        updatedCity.enabled = false;
      }
      return {
        ...prev,
        [city]: updatedCity,
      };
    });
  };

  const handleSetDateRange = (daysAgo) => {
    const today = dayjs().startOf("day");
    const startDate = today.subtract(daysAgo, "day");

    setSettings((prev) => {
      const updated = { ...(prev || {}) };

      CITIES.forEach((key) => {
        updated[key] = {
          ...updated[key],
          startDate,
          endDate: today,
          enabled: true,
        };
      });

      return updated;
    });
  };

  const handleSetAllToToday = () => {
    handleSetDateRange(0);
  };

  const handleAuthorChange = (city, value) => {
    setAuthors((prev) => ({
      ...prev,
      [city]: value,
    }));
  };

  const handleSaveAndStart = async () => {
    try {
      await navigator.clipboard?.writeText?.("");
    } catch {}

    const formattedAuthors = Object.keys(authors || {}).reduce((acc, key) => {
      const value = authors[key];
      if (typeof value === "string") {
        acc[key] = value
          .split(",")
          .map((name) => name.trim())
          .filter(Boolean);
      } else if (Array.isArray(value)) {
        acc[key] = value;
      } else {
        acc[key] = [];
      }
      return acc;
    }, {});

    const enabledMap = {
      ansan: Boolean(settings?.ansan?.enabled),
      siheung: Boolean(settings?.siheung?.enabled),
      incheon: Boolean(settings?.incheon?.enabled),
    };

    const { error } = await supabase
      .from("routine2")
      .upsert(
        { type: "authors", data: formattedAuthors },
        { onConflict: "type" },
      );

    const { error: enabledError } = await supabase
      .from("routine2")
      .upsert(
        { type: "city_enabled", data: enabledMap },
        { onConflict: "type" },
      );

    const { error: scheduleError } = await supabase
      .from("routine2")
      .upsert(
        { type: "schedule_time", date: scheduleTime.toISOString() },
        { onConflict: "type" },
      );

    if (error || enabledError || scheduleError) {
      alert("저장 중 오류가 발생했습니다.");
      console.error(error || enabledError || scheduleError);
    } else {
      setPage(1);
    }
  };

  const handleRunMacro = async () => {
    if (isMacroRunning) return;

    const fmt = (d) => (d?.isValid?.() ? d.format("YYYY-MM-DD") : "");

    const payload = {
      schedulerEnabled: Boolean(autoEnabled),
      ansan: {
        startDate: fmt(settings?.ansan?.startDate),
        endDate: fmt(settings?.ansan?.endDate),
        enabled: Boolean(settings?.ansan?.enabled),
      },
      siheung: {
        startDate: fmt(settings?.siheung?.startDate),
        endDate: fmt(settings?.siheung?.endDate),
        enabled: Boolean(settings?.siheung?.enabled),
      },
      incheon: {
        startDate: fmt(settings?.incheon?.startDate),
        endDate: fmt(settings?.incheon?.endDate),
        enabled: Boolean(settings?.incheon?.enabled),
      },
      authors: {
        ansan: authors?.ansan ?? "",
        taebaek: authors?.taebaek ?? "",
        incheon: authors?.incheon ?? "",
        siheung: authors?.siheung ?? "",
        seobu: authors?.seobu ?? "",
      },
    };

    setIsMacroRunning(true);
    try {
      const res = await fetch("http://localhost:3333/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || "매크로 실행 요청에 실패했습니다.");
        return;
      }

      alert(
        "지정한 스케줄러, ON/OFF, 날짜, 기자 명단으로 매크로를 시작했습니다.",
      );
    } catch (error) {
      console.error(error);
      alert(
        "로컬 매크로 서버(시작_매크로서버.bat)가 켜져 있는지 확인하세요.",
      );
    } finally {
      setIsMacroRunning(false);
    }
  };

  const handleCheckButton = async () => {
    const now = dayjs();
    const todayStr = now.format("YYYY-MM-DD");

    try {
      await supabase
        .from("routine2")
        .upsert(
          { type: "check_button", date: now.toISOString() },
          { onConflict: "type" },
        );

      if (lastCheckedDate !== todayStr) {
        console.log("날짜가 변경되었습니다. 페이지를 새로고침합니다.");
        window.location.reload();
      }

      const scheduledHour = scheduleTime.hour();
      const scheduledMinute = scheduleTime.minute();

      const lowerBound = now
        .set("hour", scheduledHour)
        .set("minute", scheduledMinute)
        .subtract(5, "minute");
      const upperBound = now
        .set("hour", scheduledHour)
        .set("minute", scheduledMinute)
        .add(5, "minute");

      if (now.isAfter(lowerBound) && now.isBefore(upperBound)) {
        await navigator.clipboard.writeText("do_crawling");
        console.log("클립보드에 'do_crawling' 복사됨");
      } else {
        console.log("현재 시간이 예약된 시간 범위 내에 있지 않습니다.");
      }
    } catch (error) {
      console.error("체크 업데이트 중 오류 발생:", error);
    }
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <Box sx={{ p: 3, maxWidth: 650, mx: "auto" }}>
        <Typography variant="h5" sx={{ fontWeight: "bold", mb: 3 }}>
          크롤링 관리 시스템
        </Typography>

        <Paper
          elevation={0}
          sx={{ p: 2, mb: 4, bgcolor: "#f0f4f8", borderRadius: 2 }}
        >
          <Stack
            direction="row"
            justifyContent="space-between"
            alignItems="center"
          >
            <Box>
              <Typography variant="subtitle1" fontWeight="bold">
                완전 자동화 스케줄러
              </Typography>
              <Typography variant="body2" color="text.secondary">
                정해진 시간에 자동으로 크롤링을 시작합니다.
              </Typography>
            </Box>
            <Switch
              checked={autoEnabled}
              onChange={(e) => setAutoEnabled(e.target.checked)}
              color="primary"
            />
          </Stack>
          {autoEnabled && (
            <Box sx={{ mt: 2 }}>
              <TimePicker
                label="매일 실행 시간 설정"
                value={scheduleTime}
                onChange={(newValue) => setScheduleTime(newValue)}
                slotProps={{
                  textField: {
                    size: "small",
                    fullWidth: true,
                    sx: { bgcolor: "white" },
                  },
                }}
              />
            </Box>
          )}
          <p
            className={`${isWorking ? "text-green-700" : "text-red-700"} mt-2 font-bold`}
          >
            {isWorking
              ? "컴퓨터와 연결되어 있습니다."
              : "컴퓨터와 연결되어있지 않습니다."}
          </p>
          <Button
            fullWidth
            variant="contained"
            sx={{ height: 50, mt: 2 }}
            onClick={handleCheckButton}
          >{`체킹버튼(직접 누르지 마시오)`}</Button>
        </Paper>

        <Divider sx={{ mb: 4 }} />
        <Button
          variant="outlined"
          fullWidth
          onClick={handleSetAllToToday}
          sx={{ mb: 3, height: 45, fontWeight: "bold" }}
        >
          날짜 오늘로 통일
        </Button>
        <Button
          variant="outlined"
          fullWidth
          onClick={() => handleSetDateRange(1)}
          sx={{ mb: 3, height: 45, fontWeight: "bold" }}
        >
          날짜 어제까지 포함
        </Button>
        <Button
          variant="outlined"
          fullWidth
          onClick={() => handleSetDateRange(2)}
          sx={{ mb: 3, height: 45, fontWeight: "bold" }}
        >
          날짜 이틀전 까지 포함
        </Button>

        {Object.entries({
          ansan: "안산 보도자료",
          siheung: "시흥 보도자료",
          incheon: "인천 보도자료",
        }).map(([key, label]) => {
          const item = settings?.[key];
          const isInvalidDate = isInvalidRange(item);
          const isEnabled = Boolean(item?.enabled);

          return (
            <Box
              key={key}
              sx={{
                mb: 3,
                p: 2,
                borderRadius: 2,
                border: "1px solid",
                borderColor: isEnabled ? "primary.light" : "#eee",
                bgcolor: isEnabled ? "transparent" : "#fcfcfc",
              }}
            >
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 2 }}
              >
                <Typography
                  variant="h6"
                  sx={{
                    fontSize: "1.1rem",
                    fontWeight: "bold",
                    color: isEnabled ? "text.primary" : "text.disabled",
                  }}
                >
                  {label}
                </Typography>
                <FormControlLabel
                  control={
                    <Switch
                      checked={isEnabled}
                      onChange={() => handleToggle(key)}
                      color="primary"
                    />
                  }
                  label={
                    <Typography variant="body2" fontWeight="bold">
                      {isEnabled ? "ON" : "OFF"}
                    </Typography>
                  }
                />
              </Stack>
              <Stack direction="row" spacing={2}>
                <DatePicker
                  label="시작 날짜"
                  value={item?.startDate ?? null}
                  onChange={(val) => handleDateChange(key, "startDate", val)}
                  slotProps={{
                    textField: {
                      size: "small",
                      fullWidth: true,
                      error: isInvalidDate,
                    },
                  }}
                />
                <DatePicker
                  label="종료 날짜"
                  value={item?.endDate ?? null}
                  onChange={(val) => handleDateChange(key, "endDate", val)}
                  slotProps={{
                    textField: {
                      size: "small",
                      fullWidth: true,
                      error: isInvalidDate,
                    },
                  }}
                />
              </Stack>
            </Box>
          );
        })}

        <Divider sx={{ my: 4 }} />

        <Typography variant="h6" sx={{ fontWeight: "bold", mb: 2 }}>
          기자 명단 설정
        </Typography>
        <Paper
          variant="outlined"
          sx={{ p: 3, mb: 4, borderRadius: 2, bgcolor: "#fafafa" }}
        >
          {AUTHOR_CITIES.map((city) => (
            <Box key={city.id} sx={{ mb: 2 }}>
              <TextField
                fullWidth
                label={`${city.label} 담당 기자`}
                variant="outlined"
                size="small"
                placeholder="쉼표(,)로 구분 (예: 김기자, 이기자)"
                value={authors?.[city.id] || ""}
                onChange={(e) => handleAuthorChange(city.id, e.target.value)}
                sx={{ bgcolor: "white" }}
              />
            </Box>
          ))}
        </Paper>

        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2 }}
          onClick={() => {
            window.open("http://icinews.co.kr/icms/login.do", "_blank");
          }}
        >
          인천시사뉴스 열기
        </Button>

        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2 }}
          onClick={() => {
            window.open("http://shinews.co.kr/icms/login.do", "_blank");
          }}
        >
          시흥인터넷뉴스 열기
        </Button>

        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2 }}
          onClick={() => {
            window.open("http://asinews.co.kr/icms/login.do", "_blank");
          }}
        >
          안산인터넷뉴스 열기
        </Button>

        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2 }}
          onClick={() => {
            window.open("https://chatgpt.com/", "_blank");
          }}
        >
          챗지피티 열기
        </Button>

        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2, py: 1.5, fontWeight: "bold" }}
          onClick={handleRunMacro}
          disabled={hasInvalidDate || isMacroRunning}
        >
          {isMacroRunning
            ? "매크로 요청 중..."
            : "시작버튼 (아래버튼 누르지마시오)"}
        </Button>

        <Button
          variant="contained"
          fullWidth
          size="large"
          sx={{ mt: 2, py: 1.5, fontWeight: "bold" }}
          onClick={handleSaveAndStart}
          disabled={hasInvalidDate}
        >
          설정 저장 및 크롤링 시작
        </Button>
      </Box>
    </LocalizationProvider>
  );
}