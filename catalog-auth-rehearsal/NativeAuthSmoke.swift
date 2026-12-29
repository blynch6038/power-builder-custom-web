import Foundation

private struct Settings: Decodable {
    let url: String, key: String, password: String, emails: [String], ids: [String], digest: String
}
private struct Login: Decodable {
    let access_token: String, refresh_token: String
    let user: User
    struct User: Decodable { let id: String }
}
private enum Failure: Error { case invalidURL, invalidResponse, assertion(String) }
private func check(_ ok: Bool, _ message: String) throws { if !ok { throw Failure.assertion(message) } }

@main struct NativeAuthSmoke {
    static func request(_ settings: Settings, path: String, method: String="GET", token: String?=nil, body: [String:String]?=nil) async throws -> (Data,Int) {
        guard settings.url == "http://127.0.0.1:19002", let url = URL(string: settings.url + path), url.host == "127.0.0.1" else { throw Failure.invalidURL }
        var request=URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:20)
        request.httpMethod=method
        request.setValue(settings.key,forHTTPHeaderField:"apikey")
        request.setValue("Bearer "+(token ?? settings.key),forHTTPHeaderField:"Authorization")
        if let body {
            request.setValue("application/json",forHTTPHeaderField:"Content-Type")
            request.httpBody=try JSONEncoder().encode(body)
        }
        let (data,r)=try await URLSession.shared.data(for:request)
        guard let http=r as? HTTPURLResponse else { throw Failure.invalidResponse }
        return (data,http.statusCode)
    }
    static func login(_ settings: Settings,index: Int) async throws -> Login {
        let (d,s)=try await request(settings,path:"/auth/v1/token?grant_type=password",method:"POST",body:["email":settings.emails[index],"password":settings.password])
        try check(s==200,"Native password sign-in failed")
        let l=try JSONDecoder().decode(Login.self,from:d)
        try check(l.user.id==settings.ids[index],"Native user mismatch")
        return l
    }
    static func main() async throws {
        let args=CommandLine.arguments
        try check(args.count==3,"Usage: test <fixture config> <original|custom>")
        let settings=try JSONDecoder().decode(Settings.self,from:Data(contentsOf:URL(fileURLWithPath:args[1])))
        let product=args[2]
        try check(["original","custom"].contains(product),"Unknown product")
        let index=product=="original" ? 0 : 1
        let (_,badStatus)=try await request(settings,path:"/auth/v1/token?grant_type=password",method:"POST",body:["email":settings.emails[index],"password":settings.password+"bad"])
        try check(badStatus>=400,"Native bad password accepted")
        let l=try await login(settings,index:index)
        let (rd,rs)=try await request(settings,path:"/auth/v1/token?grant_type=refresh_token",method:"POST",body:["refresh_token":l.refresh_token])
        try check(rs==200,"Native token refresh failed")
        let refreshed=try JSONDecoder().decode(Login.self,from:rd)
        try check(refreshed.user.id==settings.ids[index],"Native refreshed user mismatch")
        let (_,us)=try await request(settings,path:"/auth/v1/user",token:refreshed.access_token)
        try check(us==200,"Native get user failed")
        let base=URL(string:settings.url)!
        let transport=CatalogREST(baseURL:base,publishableKey:settings.key,accessToken:refreshed.access_token)
        let snapshot=try await transport.fetch(product:product)
        try check(snapshot?.bundle.exercises.count==505,"Native paginated catalog count")
        try check(snapshot?.manifest.snapshot_sha256==settings.digest,"Native catalog digest")
        let outside=try await login(settings,index:2)
        let outsiderTransport=CatalogREST(baseURL:base,publishableKey:settings.key,accessToken:outside.access_token)
        let hidden=try await outsiderTransport.fetch(product:product)
        try check(hidden==nil,"Native nonmember catalog visible")
        let anonTransport=CatalogREST(baseURL:base,publishableKey:settings.key,accessToken:settings.key)
        do {
            _=try await anonTransport.fetch(product:product)
            throw Failure.assertion("Native anonymous catalog accessible")
        } catch CatalogFailure.unavailable {}
        // The executable uses a temporary HOME and synthetic account IDs.
        CatalogCache.save(snapshot,account:refreshed.user.id,product:product)
        defer { CatalogCache.save(nil,account:refreshed.user.id,product:product) }
        try check(CatalogCache.read(account:refreshed.user.id,product:product)?.bundle.exercises.count==505,"Native cache read failed")
        try check(CatalogCache.read(account:outside.user.id,product:product)==nil,"Native cache crossed accounts")
        let (_,out)=try await request(settings,path:"/auth/v1/logout?scope=local",method:"POST",token:refreshed.access_token)
        try check((200..<300).contains(out),"Native sign-out failed")
        print("PASS \(product) native URLSession sign-in, refresh, catalog paging, checksum, account isolation and sign-out")
    }
}
