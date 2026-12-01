package com.example.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ReturnStatus
import com.example.data.ReturnType
import com.example.ui.theme.RetailBlueDark
import com.example.ui.theme.RetailBlueLight
import com.example.ui.theme.RetailCyanLight
import com.example.ui.theme.StatusCompletedBg
import com.example.ui.theme.StatusCompletedText
import com.example.ui.theme.StatusProcessingBg
import com.example.ui.theme.StatusProcessingText
import com.example.ui.theme.StatusRejectedBg
import com.example.ui.theme.StatusRejectedText
import com.example.ui.theme.StatusSentBg
import com.example.ui.theme.StatusSentText
import com.example.ui.theme.StatusWaitingBg
import com.example.ui.theme.StatusWaitingText

data class StatusColorTokens(
    val textColor: Color,
    val bgColor: Color
)

fun statusTokens(status: ReturnStatus): StatusColorTokens = when (status) {
    ReturnStatus.WAITING -> StatusColorTokens(StatusWaitingText, StatusWaitingBg)
    ReturnStatus.SENT_TO_SUPPLIER -> StatusColorTokens(StatusSentText, StatusSentBg)
    ReturnStatus.PROCESSING -> StatusColorTokens(StatusProcessingText, StatusProcessingBg)
    ReturnStatus.COMPLETED -> StatusColorTokens(StatusCompletedText, StatusCompletedBg)
    ReturnStatus.REJECTED -> StatusColorTokens(StatusRejectedText, StatusRejectedBg)
}

@Composable
fun StatusBadge(
    status: ReturnStatus,
    compact: Boolean = false,
    modifier: Modifier = Modifier
) {
    val tokens = statusTokens(status)
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = tokens.bgColor
    ) {
        Row(
            modifier = Modifier.padding(
                horizontal = if (compact) 8.dp else 10.dp,
                vertical = if (compact) 4.dp else 5.dp
            ),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(tokens.textColor)
            )
            Text(
                text = if (compact) status.shortLabelId else status.labelId,
                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                color = tokens.textColor,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun ReturnTypeBadge(
    returnType: ReturnType,
    modifier: Modifier = Modifier
) {
    val bgColor = if (returnType == ReturnType.SUPPLIER) RetailBlueLight else RetailCyanLight
    val textColor = if (returnType == ReturnType.SUPPLIER) RetailBlueDark else Color(0xFF0369A1)
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(8.dp),
        color = bgColor
    ) {
        Text(
            text = returnType.shortLabelId,
            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
            color = textColor,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
        )
    }
}
