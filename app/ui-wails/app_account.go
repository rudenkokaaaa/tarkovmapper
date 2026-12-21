package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"tarkov-screenshot-analyzer/internal/config"
	"tarkov-screenshot-analyzer/internal/credentials"
)

type accountSession struct {
	ClientID     string `json:"clientId"`
	AccessToken  string `json:"accessToken"`
	RefreshToken string `json:"refreshToken"`
	ExpiresAt    int64  `json:"expiresAt"`
}

func (a *App) accountRequest(action string, body interface{}, token string) (*accountSession, error) {
	data, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequest("POST", config.APIBaseURL+"/api/auth/"+action, bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	client := &http.Client{Timeout: config.RequestTimeout}
	res, err := client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("Сервер авторизации недоступен: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("Ошибка авторизации (%d). Проверьте логин и пароль; пароль должен содержать минимум 12 символов", res.StatusCode)
	}
	var session accountSession
	if err = json.NewDecoder(io.LimitReader(res.Body, 8192)).Decode(&session); err != nil {
		return nil, err
	}
	return &session, nil
}
func (a *App) saveSession(session *accountSession) error {
	data, err := json.Marshal(session)
	if err != nil {
		return err
	}
	sealed, err := credentials.Protect(data)
	if err != nil {
		return err
	}
	if err = os.MkdirAll(a.dataDir, 0700); err != nil {
		return err
	}
	file := filepath.Join(a.dataDir, "account.dat")
	if err = os.WriteFile(file+".tmp", sealed, 0600); err != nil {
		return err
	}
	return os.Rename(file+".tmp", file)
}
func (a *App) loadSession() (*accountSession, error) {
	data, err := os.ReadFile(filepath.Join(a.dataDir, "account.dat"))
	if err != nil {
		return nil, fmt.Errorf("Войдите в аккаунт или зарегистрируйтесь")
	}
	plain, err := credentials.Unprotect(data)
	if err != nil {
		return nil, err
	}
	var session accountSession
	err = json.Unmarshal(plain, &session)
	return &session, err
}
func (a *App) AccountLogin(login, password, displayName string, register bool) error {
	action := "login"
	if register {
		action = "register"
	}
	session, err := a.accountRequest(action, map[string]string{"login": login, "password": password, "displayName": displayName}, "")
	if err != nil {
		return err
	}
	return a.saveSession(session)
}
func (a *App) AccountLogout() error {
	session, err := a.loadSession()
	if err != nil {
		return err
	}
	if _, err = a.accountRequest("logout", map[string]string{}, session.AccessToken); err != nil {
		return err
	}
	_ = a.DisconnectFromPartyServer()
	return os.Remove(filepath.Join(a.dataDir, "account.dat"))
}
