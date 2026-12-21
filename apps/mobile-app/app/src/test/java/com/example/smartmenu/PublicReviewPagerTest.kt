package com.example.smartmenu

import com.example.smartmenu.data.model.PublicReviewPageDto
import com.example.smartmenu.data.model.ReviewDto
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.network.AppError
import com.example.smartmenu.ui.screens.PublicReviewPager
import com.example.smartmenu.ui.screens.pageCount
import org.junit.Assert.*
import org.junit.Test

class PublicReviewPagerTest {
    private val pager = PublicReviewPager()

    private fun respond(total: Int, page: Int = pager.target) {
        pager.complete(pager.revision, RepoResult.Success(
            PublicReviewPageDto(total = total, page = page, pageSize = 5)
        ))
    }

    @Test
    fun pageBoundsAndEmptyList() {
        respond(0)
        assertEquals(1, pager.data!!.pageCount)
        respond(10)
        pager.request(3)
        assertEquals(2, pager.target)
        pager.request(0)
        assertEquals(1, pager.target)
        respond(11)
        assertEquals(3, pager.data!!.pageCount)
    }

    @Test
    fun keepsServerRankingForBothOrders() {
        fun review(id: Int) = ReviewDto(id, id, "Test", "OK", "2026-01-01",
            null, null, 1, null)
        for (order in listOf("Newest", "Similarity")) {
            val ids = if (order == "Newest") listOf(2, 1) else listOf(1, 2)
            val page = PublicReviewPageDto(items = ids.map { review(it) }, total = 2, order = order)
            pager.complete(pager.revision, RepoResult.Success(page))
            assertEquals(order, pager.data!!.order)
            assertEquals(ids, pager.data!!.items.map { it.id })
        }
    }

    @Test
    fun retryKeepsOldPageAndRequestsFailedPage() {
        respond(8)
        pager.request(2)
        pager.complete(pager.revision, RepoResult.Failure(AppError("offline")))
        assertEquals(1, pager.data!!.page)
        assertEquals("offline", pager.error)
        pager.request()
        assertEquals(2, pager.target)
        respond(8)
        assertEquals(2, pager.data!!.page)
        assertNull(pager.error)
    }

    @Test
    fun deletionFallsBackToLastExistingPage() {
        respond(11)
        pager.request(3)
        respond(11)
        pager.refresh()
        respond(10)
        assertTrue(pager.loading)
        assertEquals(2, pager.target)
        respond(10)
        assertFalse(pager.loading)
        assertEquals(2, pager.data!!.page)
    }

    @Test
    fun refreshRejectsLatePageResponse() {
        respond(8)
        pager.request(2)
        val old = pager.revision
        pager.refresh(firstPage = true)
        pager.complete(old, RepoResult.Success(PublicReviewPageDto(page = 2, total = 8, pageSize = 5)))
        assertNull(pager.data)
        assertEquals(1, pager.target)
        respond(9)
        assertEquals(1, pager.data!!.page)
    }
}
