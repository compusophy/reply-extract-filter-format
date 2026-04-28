import { useState, useEffect } from "react";
import { Copy, Download, Loader2, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CsvEditor } from "@/components/CsvEditor";
import { EnsResolver } from "@/components/EnsResolver";

interface ExtractedData {
  hash: string;
  fid: number;
  username: string;
  text: string;
  ens: string[];
}

export default function App() {
  const [apiKey, setApiKey] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<ExtractedData[]>([]);
  const [progressLog, setProgressLog] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState("extractor");
  const [ensToResolve, setEnsToResolve] = useState<string[]>([]);

  // Load API key from local storage on mount
  useEffect(() => {
    const saved = localStorage.getItem("neynar_api_key");
    if (saved) setApiKey(saved);
  }, []);

  const handleApiKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setApiKey(e.target.value);
    localStorage.setItem("neynar_api_key", e.target.value);
  };

  const addLog = (msg: string) => {
    setProgressLog((prev) => [...prev, msg]);
  };

  // Helper to extract .eth addresses
  const extractEns = (text: string): string[] => {
    const matches = text.match(/[a-zA-Z0-9-]+\.eth/gi);
    if (!matches) return [];
    // Deduplicate and lowercase
    return Array.from(new Set(matches.map((m) => m.toLowerCase())));
  };

  const traverseReplies = (cast: any, extracted: ExtractedData[]) => {
    if (!cast) return;

    if (cast.direct_replies && Array.isArray(cast.direct_replies)) {
      for (const reply of cast.direct_replies) {
        if (reply.text) {
          const ens = extractEns(reply.text);
          if (ens.length > 0) {
            extracted.push({
              hash: reply.hash,
              fid: reply.author?.fid || 0,
              username: reply.author?.username || "unknown",
              text: reply.text,
              ens,
            });
          }
        }
        traverseReplies(reply, extracted);
      }
    }
  };

  const handleFetch = async () => {
    if (!apiKey) {
      setError("Please provide a Neynar API key.");
      return;
    }
    if (!identifier) {
      setError("Please provide a cast hash or URL.");
      return;
    }

    setIsLoading(true);
    setError("");
    setResults([]);
    setProgressLog([]);
    addLog(`Starting extraction for ${identifier}...`);

    try {
      let type = "url";
      if (identifier.startsWith("0x") && identifier.length === 42) {
        type = "hash";
      }

      addLog(`Calling Neynar API with type=${type}...`);
      
      const extracted: ExtractedData[] = [];
      let cursor = "";
      let hasMore = true;
      let pageCount = 0;

      while (hasMore) {
        pageCount++;
        let url = `https://api.neynar.com/v2/farcaster/cast/conversation?identifier=${encodeURIComponent(identifier)}&type=${type}&reply_depth=2&limit=50&include_chronological_parent_casts=false`;
        if (cursor) {
          url += `&cursor=${encodeURIComponent(cursor)}`;
        }
        
        addLog(`Fetching page ${pageCount} from Neynar...`);
        const res = await fetch(url, {
          headers: {
            "accept": "application/json",
            "api_key": apiKey,
          },
        });

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Neynar API Error (${res.status}): ${errText}`);
        }

        const data = await res.json();
        
        if (data?.conversation?.cast) {
          traverseReplies(data.conversation.cast, extracted);
        } else {
          throw new Error("Unexpected API response structure: missing conversation.cast");
        }

        if (data.next?.cursor) {
          cursor = data.next.cursor;
        } else {
          hasMore = false;
        }
      }

      addLog("Parsing replies for .eth addresses...");

      // Deduplicate results by cast hash in case replies are repeated across pagination
      const uniqueResults = Array.from(
        new Map(extracted.map(item => [item.hash, item])).values()
      );

      setResults(uniqueResults);
      addLog(`Done. Found ${uniqueResults.length} replies containing .eth references.`);
      
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An unexpected error occurred");
      addLog(`Failed: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const downloadCsv = () => {
    if (results.length === 0) return;
    
    const headers = ["FID", "Username", "ENS Found", "Cast Hash", "Text"];
    
    const rows = results.map((r) => [
      r.fid,
      r.username,
      r.ens.join(" | "),
      r.hash,
      `"${r.text.replace(/"/g, '""')}"` // Escape quotes for CSV
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map(r => r.join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "ens_extract.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-slate-200 p-4 md:p-8 font-sans flex flex-col">
      <div className="max-w-5xl mx-auto space-y-6 w-full flex-grow flex flex-col">
        
        <header className="flex flex-col md:flex-row md:justify-between items-start md:items-end border-b border-white/10 pb-6 mb-8 gap-4">
          <div>
            <h1 className="text-4xl font-serif italic text-white tracking-tight">
              Farcaster ENS Extractor
            </h1>
            <p className="text-slate-500 text-sm mt-1 uppercase tracking-widest">
              Neynar Data Extraction Engine
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[10px] text-slate-500 uppercase font-bold">API Status</p>
              <p className="text-xs text-emerald-400 font-mono">CONNECTED</p>
            </div>
            <div className="h-10 w-10 rounded-full border border-white/20 flex items-center justify-center bg-white/5">
              <div className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]"></div>
            </div>
          </div>
        </header>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-grow flex flex-col">
          <TabsList className="bg-[#14161B] border border-white/5 mb-6 w-fit h-auto p-1 rounded-full text-slate-400">
            <TabsTrigger value="extractor" className="rounded-full data-[state=active]:bg-indigo-600 data-[state=active]:text-white px-6 py-2 text-xs uppercase tracking-widest font-bold">
              Extractor
            </TabsTrigger>
            <TabsTrigger value="editor" className="rounded-full data-[state=active]:bg-indigo-600 data-[state=active]:text-white px-6 py-2 text-xs uppercase tracking-widest font-bold">
              CSV Editor
            </TabsTrigger>
            <TabsTrigger value="resolver" className="rounded-full data-[state=active]:bg-indigo-600 data-[state=active]:text-white px-6 py-2 text-xs uppercase tracking-widest font-bold">
              ENS Resolver
            </TabsTrigger>
          </TabsList>

          <div className="flex-grow">
            <TabsContent value="extractor" className="m-0 h-full">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-full">
                <div className="md:col-span-1 space-y-6">
                  <Card className="bg-[#14161B] border-white/5 rounded-xl text-slate-200">
                    <CardHeader>
                      <CardTitle className="text-xl font-serif italic text-white">Configuration</CardTitle>
                      <CardDescription className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-1">Configure your Neynar credentials and target cast.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="api_key" className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Neynar API Key</Label>
                        <Input
                          id="api_key"
                          type="password"
                          placeholder="••••••••••••••••••••••••"
                          value={apiKey}
                          onChange={handleApiKeyChange}
                          className="w-full bg-black/40 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-indigo-500 outline-none transition-colors text-slate-200"
                        />
                        <p className="text-[10px] text-slate-500 tracking-wider">
                          Saved locally in your browser. Get one at <a href="https://neynar.com" target="_blank" rel="noreferrer" className="underline hover:text-white">neynar.com</a>.
                        </p>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="identifier" className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Cast Hash or URL</Label>
                        <Input
                          id="identifier"
                          type="text"
                          placeholder="https://warpcast.com/... or 0x..."
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          className="w-full bg-black/40 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-indigo-500 outline-none transition-colors text-slate-200"
                        />
                      </div>
                    </CardContent>
                    <CardFooter>
                      <Button 
                        className="w-full bg-white text-black font-semibold py-3 rounded text-sm hover:bg-slate-200 transition-colors uppercase tracking-widest mt-4 border-0" 
                        onClick={handleFetch} 
                        disabled={isLoading || !identifier || !apiKey}
                      >
                        {isLoading ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Fetching...
                          </>
                        ) : (
                          <>
                            <Search className="w-4 h-4 mr-2" />
                            Extract ENS Names
                          </>
                        )}
                      </Button>
                    </CardFooter>
                  </Card>

                  {progressLog.length > 0 && (
                    <Card className="bg-[#14161B] border-white/5 rounded-xl text-slate-200">
                      <CardHeader className="py-4">
                        <CardTitle className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Activity Log</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ScrollArea className="h-[200px] w-full rounded-md border border-white/5 p-4 bg-black/40 text-indigo-400 text-xs font-mono">
                          {progressLog.map((log, i) => (
                            <div key={i} className="mb-1">{"> "} {log}</div>
                          ))}
                        </ScrollArea>
                      </CardContent>
                    </Card>
                  )}
                  
                  {error && (
                    <Alert variant="destructive" className="bg-red-950/50 border-red-900 text-red-200">
                      <AlertTitle>Error</AlertTitle>
                      <AlertDescription className="break-all text-xs">{error}</AlertDescription>
                    </Alert>
                  )}
                </div>

                <div className="md:col-span-2 h-full">
                  <Card className="h-full flex flex-col bg-[#14161B] border-white/5 rounded-xl text-slate-200 overflow-hidden">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 p-6 border-b border-white/5">
                      <div>
                        <CardTitle className="text-xl font-serif italic text-white">Extraction Results</CardTitle>
                        <CardDescription className="text-xs uppercase tracking-wider text-slate-400 font-semibold mt-1">
                          Found {results.length} matching replies
                        </CardDescription>
                      </div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={downloadCsv} 
                        disabled={results.length === 0}
                        className="flex items-center gap-2 px-4 py-2 border border-white/10 rounded-full bg-transparent hover:bg-white/5 text-xs text-white uppercase tracking-tighter transition-colors"
                      >
                        <Download className="w-3 h-3 mr-2" />
                        Download CSV
                      </Button>
                    </CardHeader>
                    <CardContent className="flex-1 p-0">
                      {results.length > 0 ? (
                        <ScrollArea className="h-[500px] w-full">
                          <Table>
                            <TableHeader className="sticky top-0 bg-black/20 text-[10px] uppercase text-slate-500 font-bold tracking-widest z-10 border-b border-white/5">
                              <TableRow className="border-none hover:bg-transparent">
                                <TableHead className="px-6 py-4 text-slate-500">User</TableHead>
                                <TableHead className="px-6 py-4 text-slate-500">ENS Extracted</TableHead>
                                <TableHead className="px-6 py-4 text-slate-500">Original Text</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody className="text-sm font-mono text-slate-300">
                              {results.map((r, i) => (
                                <TableRow key={i} className="hover:bg-white/5 transition-colors group border-b border-white/5">
                                  <TableCell className="px-6 py-4 w-[150px]">
                                    <div className="flex flex-col">
                                      <span className="font-medium text-sm text-slate-200">@{r.username}</span>
                                      <span className="text-xs text-slate-500">fid: {r.fid}</span>
                                    </div>
                                  </TableCell>
                                  <TableCell className="px-6 py-4">
                                    <div className="flex flex-wrap gap-1">
                                      {r.ens.map((e, idx) => (
                                        <Badge key={idx} className="bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 border-0 rounded font-mono text-xs">{e}</Badge>
                                      ))}
                                    </div>
                                  </TableCell>
                                  <TableCell className="px-6 py-4 text-sm max-w-xs truncate opacity-70" title={r.text}>
                                    {r.text}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </ScrollArea>
                      ) : (
                        <div className="h-[500px] flex items-center justify-center bg-black/10 text-slate-500 font-mono text-sm">
                          {isLoading ? "Analyzing conversation tree..." : "No results yet. Run an extraction."}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>
            
            <TabsContent value="editor" className="m-0 h-full">
              <CsvEditor onSendToResolver={(ensList) => {
                setEnsToResolve(ensList);
                setActiveTab("resolver");
              }} />
            </TabsContent>

            <TabsContent value="resolver" className="m-0 h-full">
              <EnsResolver initialEnsList={ensToResolve} />
            </TabsContent>
          </div>
        </Tabs>

        <footer className="mt-8 border-t border-white/10 pt-4 flex justify-between items-center text-[10px] text-slate-500 uppercase tracking-widest font-bold">
          <div className="flex gap-6">
            <span>Session: Active</span>
          </div>
          <div className="text-indigo-400">Design System: Sophisticated Dark v1.0.4</div>
        </footer>

      </div>
    </div>
  );
}

