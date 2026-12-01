# AndroClaw 0.2

[English](README.md) · [한국어](README.ko.md) · [中文](README.zh.md)

Android 内で OpenClaw を実行する個人用 AI ワークスペースです。通常のアプリ設定に、別途 Termux アプリやターミナル操作は必要ありません。

**現在のバージョンは 0.2 テストプレビュー（バージョンコード 200）です。** [署名済み APK](https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk) · [リリース情報](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2)

## 主な画面

- **Assistant**: ストリーミング会話、履歴・モデル検索、ファイル・写真、ツール承認、停止、承認設定を維持する再生成。
- **Activity**: 実際の承認要求、スケジュール・タイムゾーンの編集、保存された実行結果。
- **Mind**: メモリ・アイデンティティの正規ファイル、専門アシスタントの設定、実際のチェックインとメモリ統合設定・記録。
- **Workspace**: 範囲を限定したファイル参照、スキル、チャネル接続、実際のブラウザー利用状態。

Settings は各画面から利用できます。ライト/ダーク、動き・透明度の抑制、広い画面でのナビゲーションに対応します。保存上限内の未送信テキストとモデル選択はプロセス再生成後も復元されますが、添付ファイルは再選択が必要です。

## インストールと制限

Android 7.0 以降、ARM64 または x86_64、初回ダウンロード用ネットワークと 2GB 以上の空き容量が必要です。APK は約 9.9MB で、ランタイム全体は初回設定時に取得します。既存の公式アプリと同じ署名 ID を使用します。アンインストールすると個人データは削除されます。

0.2 はテストプレビューです。ユーザーの指示で残りのクラウド Android 検証を中止し、APK はローカルでビルド・署名しました。ブラウザー実行環境、完全な通知・横画面・認証情報削除の検証、実機・個人 OAuth・音声/画像モデル・バックアップ復元には未検証の範囲があります。モデル推論は設定したプロバイダーで実行されます。

- [現行ドキュメント](docs/androclaw/README.md) · [実機テスト](docs/androclaw/DEVICE-TESTING.md)
- [検証結果](docs/androclaw/TEST-REPORT.md) · [機能と制限](docs/androclaw/UI-CAPABILITIES.md)
- [開発者ガイド](android/README.md) · [コントリビューション](CONTRIBUTING.md)

継承元の独立した CLI/Termux 手順は [従来の日本語ガイド](README.upstream.ja.md) に保存しています。0.2 APK のインストール手順とは別です。
