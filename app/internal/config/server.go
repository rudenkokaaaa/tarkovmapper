package config

import "time"

const (
	APIBaseURL        = "https://tarkov.koddona.ru"
	WSBaseURL         = "wss://tarkov.koddona.ru/ws"
	PartyServerURL    = WSBaseURL
	AppVersion        = "1.0.0"
	ProtocolVersion   = 2
	ConnectionTimeout = 10 * time.Second
	RequestTimeout    = 15 * time.Second
	ReconnectInterval = 2 * time.Second
	HeartbeatInterval = 30 * time.Second
	MaxReconnectDelay = 60 * time.Second
	GameDataURL       = "https://api.tarkov.dev/graphql"
)
