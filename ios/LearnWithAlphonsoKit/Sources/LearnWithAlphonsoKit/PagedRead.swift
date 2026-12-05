import Foundation

/// Reads every row of a query that PostgREST would otherwise cut off at its row cap (`max-rows`, 1000 by default on
/// Supabase). A bare select that hits the cap returns the first rows and NO error, so a total computed from it is
/// silently wrong for exactly the heaviest learners. Mirror of `readAllRows` in src/lib/paged-read.ts.
///
/// `page(offset, limit)` runs the same query ordered by a unique column (so pages never overlap or skip) and returns the
/// rows plus the exact total from `Content-Range` (`Prefer: count=exact`), when the server gave one.
/// - The next page starts where the rows actually received end, so a server cap smaller than `pageSize` still reads all.
/// - With a count, it stops once that many rows arrived; without one, on the first short page.
/// - An empty page before the count is reached means rows moved mid-read: that throws rather than returning a partial list.
/// - Any page error propagates, never a partial result; `maxPages` turns a runaway loop into an error.
enum PagedRead {
    static let pageSize = 1000
    static let maxPages = 200

    static func readAll<Row>(
        pageSize: Int = PagedRead.pageSize,
        maxPages: Int = PagedRead.maxPages,
        page: (_ offset: Int, _ limit: Int) async throws -> (rows: [Row], count: Int?)
    ) async throws -> [Row] {
        var all: [Row] = []
        var expected: Int?
        for _ in 0..<maxPages {
            let result = try await page(all.count, pageSize)
            if expected == nil { expected = result.count }
            all.append(contentsOf: result.rows)
            if result.rows.isEmpty {
                if let expected, all.count < expected { throw ProgressSyncError.invalidPayload }
                return all
            }
            if let expected {
                if all.count >= expected { return all }
            } else if result.rows.count < pageSize {
                return all
            }
        }
        throw ProgressSyncError.invalidPayload
    }
}
